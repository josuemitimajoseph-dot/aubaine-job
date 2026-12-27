import { useState } from "react";
import { ArrowRight, ChevronDown, Filter, Search } from "lucide-react";
import { PageHeading } from "../components/ui";
import { useI18n } from "../lib/i18n";
import { TRAINING_CATEGORIES, TRAINING_LINKS } from "../lib/training-links";

export function FormationPage() {
  const { t } = useI18n();
  const [category, setCategory] = useState<(typeof TRAINING_CATEGORIES)[number]>("Toutes");
  const [query, setQuery] = useState("");
  const q = query.trim().toLocaleLowerCase("fr");
  const visible = TRAINING_LINKS.filter((link) =>
    (category === "Toutes" || link.category === category)
    && (!q || `${link.name} ${link.organization} ${link.domains}`.toLocaleLowerCase("fr").includes(q)),
  );
  return (
    <>
      <PageHeading
        title={t("formation.title")}
        description={t("formation.description", { count: TRAINING_LINKS.length })}
      />
      <div className="alert alert-info"><span>
        L’Espace AUBAINE Formation gratuit référence ces plateformes ; AUBAINE JOB ne dispense pas ces cours
        et ne collecte aucun compte. Les liens s’ouvrent dans un nouvel onglet ; vérifiez toujours l’adresse
        officielle avant de créer un compte.
      </span></div>
      <section className="toolbar" aria-label="Filtres des formations">
        <label className="search-field">
          <Search size={17} />
          <span className="sr-only">Rechercher une formation</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Organisation, domaine, compétence…" />
        </label>
        <label className="select-filter">
          <Filter size={16} />
          <span className="sr-only">Catégorie de formation</span>
          <select value={category} onChange={(event) => setCategory(event.target.value as (typeof TRAINING_CATEGORIES)[number])}>
            {TRAINING_CATEGORIES.map((item) => <option value={item} key={item}>{item}</option>)}
          </select>
          <ChevronDown size={15} />
        </label>
        <span className="result-count">{visible.length} plateforme{visible.length === 1 ? "" : "s"}</span>
      </section>
      <div className="formation-grid">
        {visible.map((link) => <article className="formation-card" key={link.name}>
          <div className="formation-card-top"><span className="formation-category">{link.category}</span><span className="formation-free">Gratuit</span></div>
          <h3>{link.name}</h3>
          <p className="formation-org">{link.organization}</p>
          <p className="formation-domains">{link.domains}</p>
          <a className="button button-outline" href={link.url} target="_blank" rel="noopener noreferrer">Ouvrir la plateforme <ArrowRight size={14} /></a>
        </article>)}
      </div>
    </>
  );
}

