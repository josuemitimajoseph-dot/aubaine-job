import { useMemo } from "react";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { detectAiWriting } from "../lib/ai-writing";
import { useI18n } from "../lib/i18n";

/** Contrôle visible des tics d'écriture IA sur un document ou une adaptation. */
export function AiWritingAudit({ text, compact = false }: { text: string; compact?: boolean }) {
  const { t } = useI18n();
  const report = useMemo(() => detectAiWriting(text), [text]);
  const clean = report.findings.length === 0;
  return (
    <div className={`ai-writing-audit ${clean ? "ai-writing-clean" : "ai-writing-flagged"}`} role="status">
      <div className="ai-writing-head">
        {clean ? <ShieldCheck size={15} /> : <AlertTriangle size={15} />}
        <strong>{t("aiWriting.title")}</strong>
        <span>{clean ? t("aiWriting.clean") : t("aiWriting.score", { score: report.score, count: report.findings.length })}</span>
      </div>
      {!compact && <p className="ai-writing-note">{t("aiWriting.note")}</p>}
      {!clean && (
        <ul className="ai-writing-findings">
          {report.findings.slice(0, compact ? 2 : 5).map((finding, index) => (
            <li key={`${finding.rule}-${finding.index}-${index}`}>
              {t("aiWriting.example", { match: finding.match.slice(0, 60) })} — {finding.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
