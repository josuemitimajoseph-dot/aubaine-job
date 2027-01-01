import {
  IMPACT_STATUS_LABELS,
  formatImpactAmount,
  impactBudgetTotal,
  impactDisbursedTotal,
  impactProjectToHtml,
  type ImpactProject,
} from "./impact";

function lines(value: string): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Export Word (.docx) d'un projet, généré à la demande (chargement différé de docx). */
export async function createImpactDocx(project: ImpactProject): Promise<Blob> {
  const { Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } =
    await import("docx");
  const cell = (value: string, bold = false) =>
    new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: value, bold })] })] });
  const section = (title: string, content: string) => [
    new Paragraph({ text: title, heading: HeadingLevel.HEADING_2 }),
    ...(content.trim()
      ? lines(content).map((line) => new Paragraph(line))
      : [new Paragraph("—")]),
  ];
  const listSection = (title: string, items: string[]) => [
    new Paragraph({ text: title, heading: HeadingLevel.HEADING_2 }),
    ...(items.filter((item) => item.trim()).length
      ? items.filter((item) => item.trim()).map((item) => new Paragraph({ text: `• ${item}`, bullet: { level: 0 } }))
      : [new Paragraph("—")]),
  ];
  const total = impactBudgetTotal(project.budgetLines);
  const budgetRows = [
    new TableRow({
      children: ["Catégorie", "Libellé", "Quantité", "Coût unitaire", "Montant"].map((item) => cell(item, true)),
    }),
    ...project.budgetLines.map((line) =>
      new TableRow({
        children: [
          cell(line.category || "—"),
          cell(line.label || "—"),
          cell(String(line.quantity)),
          cell(formatImpactAmount(line.unitCost, project.currency)),
          cell(formatImpactAmount(line.quantity * line.unitCost, project.currency)),
        ],
      }),
    ),
    new TableRow({
      children: [cell("Total", true), cell(""), cell(""), cell(""), cell(formatImpactAmount(total, project.currency), true)],
    }),
  ];
  const activityRows = [
    new TableRow({ children: ["Activité", "Période", "Indicateur"].map((item) => cell(item, true)) }),
    ...project.activities
      .filter((item) => item.activity.trim())
      .map((item) => new TableRow({ children: [cell(item.activity), cell(item.timeline || "—"), cell(item.indicator || "—")] })),
  ];
  const riskRows = [
    new TableRow({ children: ["Risque", "Mesure d'atténuation"].map((item) => cell(item, true)) }),
    ...project.risks
      .filter((item) => item.risk.trim())
      .map((item) => new TableRow({ children: [cell(item.risk), cell(item.mitigation || "—")] })),
  ];
  const meta = [
    project.sector,
    [project.province, project.country].filter(Boolean).join(", "),
    IMPACT_STATUS_LABELS[project.status],
  ].filter(Boolean).join(" · ");
  const document = new Document({
    sections: [{
      children: [
        new Paragraph({ text: project.title || "Projet sans titre", heading: HeadingLevel.HEADING_1 }),
        new Paragraph(meta || "AUBAINE IMPACT"),
        new Paragraph(
          `Budget total : ${formatImpactAmount(total, project.currency)} · Décaissé : ${formatImpactAmount(impactDisbursedTotal(project.disbursements), project.currency)} · Bailleur ciblé : ${project.targetFunder || "—"} · Échéance : ${project.deadline || "—"}`,
        ),
        ...section("Résumé exécutif", project.summary),
        ...section("Contexte et justification", project.context),
        ...section("Problématique", project.problem),
        ...section("Objectif général", project.generalObjective),
        ...listSection("Objectifs spécifiques", project.specificObjectives),
        ...listSection("Résultats attendus", project.results),
        new Paragraph({ text: "Activités et chronogramme", heading: HeadingLevel.HEADING_2 }),
        new Table({ rows: activityRows, width: { size: 100, type: WidthType.PERCENTAGE } }),
        ...listSection("Indicateurs de performance", project.indicators),
        new Paragraph(
          `Bénéficiaires : ${project.beneficiaries || "—"} · Directs : ${project.beneficiariesDirect} · Indirects : ${project.beneficiariesIndirect}`,
        ),
        new Paragraph({ text: "Budget détaillé", heading: HeadingLevel.HEADING_2 }),
        new Table({ rows: budgetRows, width: { size: 100, type: WidthType.PERCENTAGE } }),
        ...section("Plan de financement", project.fundingPlan),
        new Paragraph({ text: "Risques et mesures d'atténuation", heading: HeadingLevel.HEADING_2 }),
        new Table({ rows: riskRows, width: { size: 100, type: WidthType.PERCENTAGE } }),
        ...section("Pérennisation", project.sustainability),
        ...section("Mesures de sauvegarde", project.safeguarding),
        ...section("Stratégie de sortie", project.exitStrategy),
        new Paragraph(
          "Document préparé avec AUBAINE IMPACT & Financement. Vérifiez les montants et les pièces avant tout dépôt. Aucune candidature n'est envoyée automatiquement et aucun financement n'est garanti.",
        ),
      ],
    }],
  });
  return Packer.toBlob(document);
}

export function printImpactProject(project: ImpactProject): void {
  const html = impactProjectToHtml(project);
  const win = window.open("", "_blank", "noopener,noreferrer");
  if (!win) {
    // Popup bloquée : télécharge le HTML imprimable en secours.
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${(project.title || "projet").replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 60)}.html`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }
  win.document.write(html);
  win.document.close();
  win.focus();
  win.print();
}
