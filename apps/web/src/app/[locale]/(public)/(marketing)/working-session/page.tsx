import Link from '@/components/site-link';
import { useWorkingSessionCopy } from '@/features/contact/working-session-copy';
import { WorkingSessionEntry } from '@/features/contact/working-session-entry';
import { PageFrame } from '@/features/marketing/kit/page-frame';
import { marketingMetadataLayout } from '@/lib/seo/metadata';
import {
  ArrowUpIcon,
  CheckIcon,
  ClockIcon,
  FileTextIcon,
  ShieldCheckIcon,
} from '@phosphor-icons/react/dist/ssr';

const { generateMetadata } = marketingMetadataLayout('/working-session');
export { generateMetadata };

function WorkflowExample() {
  const t = useWorkingSessionCopy();
  return (
    <figure className="min-w-0 self-center">
      <figcaption className="border-border text-muted-foreground flex flex-wrap items-center justify-between gap-2 border-b pb-3 text-xs">
        <span>{t('exampleLabel')}</span>
        <span>{t('sampleData')}</span>
      </figcaption>
      <div className="border-border bg-card mt-4 overflow-hidden rounded-xl border">
        <div className="border-border flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <FileTextIcon aria-hidden className="text-muted-foreground size-5 shrink-0" />
            <p className="text-base font-medium">{t('exampleWorkflow')}</p>
          </div>
          <span dir="ltr" className="text-muted-foreground font-mono text-xs">
            INV-20418
          </span>
        </div>
        <div className="hidden px-6 py-5 sm:block">
          <ul className="text-muted-foreground space-y-3 text-sm">
            <li className="flex items-start gap-2.5">
              <CheckIcon aria-hidden className="text-foreground mt-0.5 size-4 shrink-0" />
              {t('exampleMatched')}
            </li>
            <li className="flex items-start gap-2.5">
              <CheckIcon aria-hidden className="text-foreground mt-0.5 size-4 shrink-0" />
              {t('exampleVariance')}
            </li>
          </ul>
        </div>
        <div className="bg-muted border-border border-y px-4 py-5 sm:px-6">
          <div className="flex items-start gap-3">
            <ShieldCheckIcon aria-hidden className="text-kortix-orange mt-0.5 size-5 shrink-0" />
            <div className="min-w-0 space-y-1.5">
              <p className="text-kortix-orange text-xs font-medium">{t('exampleApproval')}</p>
              <p className="text-lg leading-tight font-medium tracking-tight">
                {t('examplePaused')}
              </p>
              <p className="text-muted-foreground text-sm text-pretty">{t('exampleRule')}</p>
            </div>
          </div>
        </div>
        <div className="text-muted-foreground flex items-start gap-2.5 px-4 py-4 text-xs sm:px-6">
          <ClockIcon aria-hidden className="size-4 shrink-0" />
          <span>{t('exampleAudit')}</span>
        </div>
      </div>
    </figure>
  );
}

export default function WorkingSessionPage() {
  const t = useWorkingSessionCopy();
  const agenda = [
    ['00–05', t('step1Title'), t('step1Body')],
    ['05–15', t('step2Title'), t('step2Body')],
    ['15–25', t('step3Title'), t('step3Body')],
    ['25–30', t('step4Title'), t('step4Body')],
  ];
  const faq = [
    [t('faq1'), t('answer1')],
    [t('faq2'), t('answer2')],
    [t('faq3'), t('answer3')],
  ];

  return (
    <PageFrame>
      <section
        id="book"
        data-hero-band=""
        className="dark bg-background text-foreground scroll-mt-24 pt-20 sm:pt-24"
      >
        <div className="mx-auto grid max-w-7xl items-start gap-10 px-8 pt-8 pb-12 sm:px-12 sm:pt-12 sm:pb-16 lg:grid-cols-[minmax(0,1.19fr)_minmax(0,0.81fr)] lg:gap-16 lg:pt-16 lg:pb-20">
          <div className="min-w-0">
            <h1 className="text-4xl leading-[0.98] font-medium tracking-tighter text-balance sm:text-6xl xl:text-7xl">
              {t('title')} <span className="text-muted-foreground block">{t('titleMuted')}</span>
            </h1>
            <p className="text-muted-foreground mt-5 max-w-xl text-base leading-relaxed text-pretty sm:mt-6 sm:text-lg">
              {t('subtitle')}
            </p>
            <div className="mt-7 max-w-xl sm:mt-9">
              <WorkingSessionEntry source="working-session" />
              <p className="text-muted-foreground mt-3 text-sm leading-relaxed text-pretty">
                {t('intakeNote')}
              </p>
            </div>
          </div>
          <WorkflowExample />
        </div>
        <div className="border-border border-t">
          <ul className="text-muted-foreground mx-auto flex max-w-7xl flex-wrap items-center gap-x-7 gap-y-2 px-8 py-4 text-sm sm:px-12">
            <li>{t('proofAccess')}</li>
            <li>{t('proofApprovals')}</li>
            <li>{t('proofAudit')}</li>
            <li>{t('proofDeployment')}</li>
          </ul>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-8 px-8 py-12 sm:px-12 sm:py-18 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
        <div className="min-w-0">
          <h2 className="text-foreground text-3xl leading-tight font-medium tracking-tight text-balance sm:text-4xl">
            {t('processTitle')}
          </h2>
          <p className="text-muted-foreground mt-3 max-w-sm text-base leading-relaxed text-pretty">
            {t('processIntro')}
          </p>
          <Link
            href="#book"
            className="text-foreground mt-5 inline-flex items-center gap-2 text-sm font-medium underline-offset-4 hover:underline"
          >
            {t('cta')}
            <ArrowUpIcon aria-hidden className="size-4" />
          </Link>
        </div>
        <ol className="border-border min-w-0 divide-y border-y">
          {agenda.map(([time, title, body]) => (
            <li
              key={time}
              className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-4 py-4 sm:gap-7 sm:py-5"
            >
              <span
                dir="ltr"
                className="text-muted-foreground pt-0.5 font-mono text-xs tabular-nums"
              >
                {time}
              </span>
              <div>
                <h3 className="text-foreground text-base font-medium">{title}</h3>
                <p className="text-muted-foreground mt-1 text-sm leading-relaxed text-pretty">
                  {body}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-border border-t">
        <div className="mx-auto grid max-w-7xl gap-6 px-8 py-12 sm:px-12 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-16">
          <h2 className="text-foreground text-2xl font-medium tracking-tight sm:text-3xl">
            {t('faqTitle')}
          </h2>
          <div className="min-w-0">
            <div className="border-border divide-y border-y">
              {faq.map(([question, answer]) => (
                <details key={question} className="py-4">
                  <summary className="text-foreground cursor-pointer text-sm font-medium">
                    {question}
                  </summary>
                  <p className="text-muted-foreground mt-3 max-w-xl text-sm leading-relaxed text-pretty">
                    {answer}
                  </p>
                </details>
              ))}
            </div>
            <p className="text-muted-foreground mt-5 text-sm">
              {t('contact')}{' '}
              <Link href="/contact" className="text-foreground underline underline-offset-4">
                {t('contactLink')}
              </Link>
            </p>
          </div>
        </div>
      </section>
    </PageFrame>
  );
}
