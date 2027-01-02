import { ArrowDownToLine, ArrowRight, BriefcaseBusiness, Building2, CalendarDays, ClipboardList, Compass, GraduationCap, Plus, ShieldCheck, Sparkles } from "lucide-react";
import type { AppSection, ApplicationRecord, MasterProfile } from "../types";
import { ApplicationRow, EmptyState, PageHeading, StatBlock } from "../components/ui";
import { useI18n } from "../lib/i18n";

export function OverviewPage({
  applications,
  profile,
  onNavigate,
  onNewApplication,
}: {
  applications: ApplicationRecord[];
  profile: MasterProfile;
  onNavigate: (section: AppSection) => void;
  onNewApplication: () => void;
}) {
  const { t } = useI18n();
  const active = applications.filter((item) => !["closed", "rejected"].includes(item.status));
  const submitted = applications.filter((item) => ["submitted", "confirmation_unverified", "follow_up", "interview", "offer_received"].includes(item.status));
  const interviews = applications.filter((item) => item.status === "interview");
  const dueFollowUps = applications.filter((item) => item.followUpAt && item.followUpAt <= new Date().toISOString().slice(0, 10));
  const missingProfile = [
    !profile.fullName,
    !profile.headline,
    !profile.experience,
    !profile.education,
    !profile.skills,
    !profile.languages,
  ].filter(Boolean).length;
  const recent = [...applications].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4);
  const nextStep = missingProfile ? "profile" : dueFollowUps.length ? "followups" : "opportunity";

  return (
    <>
      <PageHeading
        title={t("overview.greeting", { name: profile.fullName ? `, ${profile.fullName.split(" ")[0]}` : "" })}
        description={t("overview.description")}
        action={<button className="button button-primary" onClick={onNewApplication}><Plus size={17} /> {t("overview.newApplication")}</button>}
      />
      <section className="next-action-panel" aria-labelledby="next-action-title">
        <div className="next-action-copy">
          <div className="panel-kicker"><span className="pulse-dot" /> {t("overview.kicker")}</div>
          <h2 id="next-action-title">
            {nextStep === "profile" ? t("overview.nextProfile") : nextStep === "followups" ? t("overview.nextFollowups") : t("overview.nextOpportunity")}
          </h2>
          <p>
            {nextStep === "profile"
              ? t("overview.nextProfileText", { count: missingProfile })
              : nextStep === "followups"
                ? t("overview.nextFollowupsText", { count: dueFollowUps.length })
                : t("overview.nextOpportunityText")}
          </p>
          <button className="button button-light" onClick={() => onNavigate(missingProfile ? "profile" : dueFollowUps.length ? "applications" : "search")}>
            {nextStep === "profile" ? t("overview.ctaProfile") : nextStep === "followups" ? t("overview.ctaFollowups") : t("overview.ctaSearch")} <ArrowRight size={16} />
          </button>
        </div>
        <div className="next-action-art" aria-hidden="true">
          <div className="orbit orbit-one"></div><div className="orbit orbit-two"></div>
          <div className="orbit-marker"><BriefcaseBusiness size={24} /></div>
          <span className="orbit-spark orbit-spark-one">✦</span><span className="orbit-spark orbit-spark-two">✳</span>
        </div>
      </section>

      <section className="stat-grid" aria-label={t("overview.statsAria")}>
        <StatBlock label={t("overview.statActive")} value={active.length} detail={t("overview.statActiveDetail")} icon={<ClipboardList size={17} />} />
        <StatBlock label={t("overview.statSubmitted")} value={submitted.length} detail={t("overview.statSubmittedDetail")} icon={<ArrowDownToLine size={17} />} />
        <StatBlock label={t("overview.statInterviews")} value={interviews.length} detail={t("overview.statInterviewsDetail")} icon={<CalendarDays size={17} />} />
      </section>

      <section className="talent-strip" aria-label={t("overview.talentAria")}>
        <button className="talent-tile talent-tile-copilot" onClick={() => onNavigate("copilot")}>
          <span className="talent-tile-icon"><Sparkles size={19} /></span>
          <div>
            <span className="talent-tile-kicker">{t("overview.tileCopilotKicker")}</span>
            <h3>{t("overview.tileCopilotTitle")}</h3>
            <p>{t("overview.tileCopilotText")}</p>
          </div>
          <ArrowRight size={17} />
        </button>
        <button className="talent-tile talent-tile-compass" onClick={() => onNavigate("compass")}>
          <span className="talent-tile-icon"><Compass size={19} /></span>
          <div>
            <span className="talent-tile-kicker">{t("overview.tileCompassKicker")}</span>
            <h3>{t("overview.tileCompassTitle")}</h3>
            <p>{t("overview.tileCompassText")}</p>
          </div>
          <ArrowRight size={17} />
        </button>
        <button className="talent-tile" onClick={() => onNavigate("talent")}>
          <span className="talent-tile-icon"><Building2 size={19} /></span>
          <div>
            <span className="talent-tile-kicker">{t("overview.tileTalentKicker")}</span>
            <h3>{t("overview.tileTalentTitle")}</h3>
            <p>{t("overview.tileTalentText")}</p>
          </div>
          <ArrowRight size={17} />
        </button>
        <button className="talent-tile talent-tile-formation" onClick={() => onNavigate("formation")}>
          <span className="talent-tile-icon"><GraduationCap size={19} /></span>
          <div>
            <span className="talent-tile-kicker">{t("overview.tileFormationKicker")}</span>
            <h3>{t("overview.tileFormationTitle")}</h3>
            <p>{t("overview.tileFormationText")}</p>
          </div>
          <ArrowRight size={17} />
        </button>
      </section>

      <section className="job-pricing-banner" aria-label={t("overview.pricingAria")}>
        <div>
          <span className="job-pricing-kicker">{t("overview.pricingKicker")}</span>
          <strong>{t("overview.pricingTitle")}</strong>
          <p>{t("overview.pricingText")}</p>
        </div>
        <button className="button button-outline" type="button" onClick={() => onNavigate("talent")}>{t("overview.pricingCta")} <ArrowRight size={15} /></button>
      </section>

      <div className="overview-lower">
        <section className="content-section recent-section">
          <div className="section-title-row">
            <div><h2>{t("overview.recentTitle")}</h2><p>{t("overview.recentDesc")}</p></div>
            <button className="text-button" onClick={() => onNavigate("applications")}>{t("overview.seeAll")} <ArrowRight size={15} /></button>
          </div>
          {recent.length ? (
            <div className="recent-list">
              {recent.map((item) => <ApplicationRow key={item.id} application={item} />)}
            </div>
          ) : (
            <EmptyState title={t("overview.emptyTitle")} description={t("overview.emptyDesc")} action={<button className="button button-outline" onClick={onNewApplication}><Plus size={16} /> {t("overview.addOffer")}</button>} />
          )}
        </section>
        <aside className="side-note">
          <div className="side-note-icon"><ShieldCheck size={19} /></div>
          <h2>{t("overview.sideTitle")}</h2>
          <p>{t("overview.sideText")}</p>
          <button className="text-button" onClick={() => onNavigate("search")}>{t("overview.sideCta")} <ArrowRight size={15} /></button>
        </aside>
      </div>
    </>
  );
}
