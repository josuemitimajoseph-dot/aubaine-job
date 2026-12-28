import { describe, expect, it } from "vitest";
import {
  buildMessages,
  deterministicAnswers,
  parseModelJson,
  sanitizeAnswers,
  sanitizeFields,
  type FieldDescriptor,
} from "./ai";

const fields: FieldDescriptor[] = [
  { id: "f1", label: "Prénom", type: "text" },
  { id: "f2", label: "E-mail", type: "email" },
  { id: "f3", label: "Niveau", type: "select", options: ["Licence", "Master"] },
  { id: "f4", label: "Date de disponibilité", type: "date" },
  { id: "f5", label: "Message", type: "textarea", maxLength: 10 },
];

describe("sanitizeFields", () => {
  it("ignore les champs sensibles ou non remplissables", () => {
    const result = sanitizeFields([
      { id: "f1", label: "Nom", type: "text" },
      { id: "f2", label: "Mot de passe", type: "password" },
      { id: "f3", label: "CV", type: "file" },
      { id: "f4", label: "Caché", type: "hidden" },
      { id: "f5", label: "Consentement", type: "checkbox" },
    ]);
    expect(result.map((field) => field.id)).toEqual(["f1"]);
  });

  it("nettoie les identifiants et limite le nombre de champs", () => {
    const result = sanitizeFields(
      Array.from({ length: 90 }, (_, index) => ({ id: `f${index + 1}`, label: `Champ ${index}`, type: "text" })),
    );
    expect(result).toHaveLength(80);
    expect(result[0].id).toBe("f1");
  });

  it("rejette les identifiants invalides", () => {
    expect(sanitizeFields([{ id: "nom", label: "Nom", type: "text" }])).toEqual([]);
  });

  it("écarte les champs sensibles même lorsque le portail les déclare comme du texte", () => {
    const result = sanitizeFields([
      { id: "f1", label: "Prénom", type: "text" },
      { id: "f2", label: "Mot de passe", type: "text" },
      { id: "f3", label: "Code de vérification", type: "text" },
      { id: "f4", label: "J'accepte la politique de confidentialité", type: "text" },
      { id: "f5", label: "Nom", name: "new-password", type: "text" },
      { id: "f6", label: "Numéro de carte bancaire", type: "text" },
      { id: "f7", label: "Résumé professionnel", type: "textarea" },
    ]);
    expect(result.map((field) => field.id)).toEqual(["f1", "f7"]);
  });
});

describe("sanitizeAnswers", () => {
  it("ne garde que les champs connus et valides", () => {
    const result = sanitizeAnswers(
      {
        answers: [
          { id: "f1", value: "Josué" },
          { id: "f2", value: "josue@example.com" },
          { id: "f3", value: "master" },
          { id: "f4", value: "demain" },
          { id: "f5", value: "Message beaucoup trop long" },
          { id: "f9", value: "Inconnu" },
        ],
      },
      fields,
    );
    expect(result).toEqual([
      { id: "f1", value: "Josué" },
      { id: "f2", value: "josue@example.com" },
      { id: "f3", value: "Master" },
      { id: "f5", value: "Message be" },
    ]);
  });

  it("accepte une liste directe", () => {
    expect(sanitizeAnswers([{ id: "f1", value: "  Josué  " }], fields)).toEqual([{ id: "f1", value: "Josué" }]);
  });

  it("rejette une option de liste absente", () => {
    expect(sanitizeAnswers({ answers: [{ id: "f3", value: "Doctorat" }] }, fields)).toEqual([]);
  });

  it("nettoie les tics IA des réponses rédactionnelles sans toucher aux identités", () => {
    const result = sanitizeAnswers({
      answers: [
        { id: "f1", value: "Crucial Delve" },
        { id: "f2", value: "Il convient de noter que je suis un professionnel chevronné et une synergie." },
      ],
    }, [
      { id: "f1", label: "Nom complet", type: "text" },
      { id: "f2", label: "Lettre de motivation", type: "textarea" },
    ], true);
    expect(result).toEqual([
      { id: "f1", value: "Crucial Delve" },
      { id: "f2", value: "Je suis un professionnel chevronné et une collaboration." },
    ]);
  });

  it("normalise les identifiants préfixés et les dates lisibles", () => {
    expect(sanitizeAnswers({ answers: [{ id: "field_04", value: "15/03/2026" }] }, [
      { id: "f4", label: "Date", type: "date" },
    ])).toEqual([{ id: "f4", value: "2026-03-15" }]);
    expect(sanitizeAnswers({ answers: [{ id: "f4", value: "03/2026" }] }, [
      { id: "f4", label: "Date", type: "date" },
    ])).toEqual([{ id: "f4", value: "2026-03-01" }]);
  });
});

describe("deterministicAnswers", () => {
  it("remplit toutes les données vérifiées du profil, sans inventer l'expérience", () => {
    const result = deterministicAnswers(
      {
        fullName: "Josué Mitima", email: "josue@example.com", phone: "+243000000000",
        city: "Bukavu", country: "RDC", headline: "Data Manager", skills: "SQL, DHIS2",
        languages: "Français", education: "Informatique de gestion",
      },
      [
        { id: "f1", label: "Full Name", type: "text", autocomplete: "name" },
        { id: "f2", label: "First Name", type: "text" },
        { id: "f3", label: "Last Name", type: "text" },
        { id: "f4", label: "E-mail", type: "email", autocomplete: "email" },
        { id: "f5", label: "Employer Name", type: "text" },
        { id: "f6", label: "Compétences", type: "textarea" },
        { id: "f7", label: "Langues", type: "text" },
        { id: "f8", label: "Formation", type: "text" },
      ],
    );
    expect(result).toEqual([
      { id: "f1", value: "Josué Mitima" },
      { id: "f2", value: "Josué" },
      { id: "f3", value: "Mitima" },
      { id: "f4", value: "josue@example.com" },
      { id: "f6", value: "SQL, DHIS2" },
      { id: "f7", value: "Français" },
      { id: "f8", value: "Informatique de gestion" },
    ]);
  });
});

describe("parseModelJson", () => {
  it("lit un JSON entouré de balises Markdown", () => {
    expect(parseModelJson("```json\n{\"answers\":[{\"id\":\"f1\",\"value\":\"Josué\"}]}\n```")).toEqual({
      answers: [{ id: "f1", value: "Josué" }],
    });
  });

  it("retourne null pour un texte non JSON", () => {
    expect(parseModelJson("Désolé, je ne peux pas répondre.")).toBeNull();
  });

  it("lit un tableau JSON direct", () => {
    expect(parseModelJson("[{\"id\":\"f1\",\"value\":\"Josué\"}]")).toEqual([
      { id: "f1", value: "Josué" },
    ]);
  });
});

describe("buildMessages", () => {
  it("transmet le profil et les champs sans données vides", () => {
    const messages = buildMessages({
      profile: { fullName: "Josué Mitima", city: "Bukavu", email: "" },
      fields,
      job: { title: "Développeur web" },
    });
    const payload = JSON.parse(messages[1].content);
    expect(payload.profil["nom complet"]).toBe("Josué Mitima");
    expect(payload.profil["adresse e-mail"]).toBeUndefined();
    expect(payload.champs).toHaveLength(5);
    expect(messages[0].content).toContain("JSON");
    expect(messages[0].content).toContain("Wikipédia:Signs of AI writing");
  });
});
