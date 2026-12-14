import Link from '@/components/site-link';
import { useWorkingSessionCopy } from '@/features/contact/working-session-copy';
import { WorkingSessionEntry } from '@/features/contact/working-session-entry';
import { Band, Heading, PageFrame } from '@/features/marketing/kit/page-frame';
import { marketingMetadataLayout } from '@/lib/seo/metadata';
import { CalendarBlankIcon, CheckSquareIcon, FlowArrowIcon } from '@phosphor-icons/react/dist/ssr';

const { generateMetadata } = marketingMetadataLayout('/working-session');
export { generateMetadata };

// Six consecutive lines from packages/starter/templates/sales/sales.yaml.
const SALES_EXCERPT = `    primary: true
    prompt_file: agents/sales.md
    skills:
      - sales-loop
      - sales-lead-research
      - sales-qualification`;

export default function WorkingSessionPage() {
  const t = useWorkingSessionCopy();
  const steps = [
    { icon: CheckSquareIcon, title: t('step1Title'), body: t('step1Body') },
    { icon: FlowArrowIcon, title: t('step2Title'), body: t('step2Body') },
    { icon: CalendarBlankIcon, title: t('step3Title'), body: t('step3Body') },
  ];
  const faq = [
    [t('faq1'), t('answer1')],
    [t('faq2'), t('answer2')],
    [t('faq3'), t('answer3')],
  ];

  return (
    <PageFrame>
      <section id="book" className="scroll-mt-24 px-8 pt-32 pb-16 lg:px-28 lg:pt-40 lg:pb-24">
        <div className="grid items-start gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
          <div className="flex min-w-0 flex-col gap-5">
            <h1 className="text-foreground text-3xl font-medium tracking-tight text-balance sm:text-4xl lg:text-[44px] lg:leading-13">
              {t('title')}
              <span className="text-muted-foreground block">{t('titleMuted')}</span>
            </h1>
            <p className="text-muted-foreground max-w-2xl text-base text-pretty sm:text-lg">
              {t('subtitle')}
            </p>
          </div>
          <div className="bg-card min-w-0 rounded-2xl border px-5 py-6 sm:px-7 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-2">
                <h2 className="text-foreground text-xl font-medium tracking-tight">
                  {t('intakeTitle')}
                </h2>
                <p className="text-muted-foreground text-sm text-pretty">{t('intakeIntro')}</p>
              </div>
              <WorkingSessionEntry source="working-session" stacked />
              <p className="text-muted-foreground text-xs">{t('intakeNote')}</p>
            </div>
          </div>
          <figure className="bg-card min-w-0 overflow-hidden rounded-xl border">
            <figcaption className="text-muted-foreground border-b px-5 py-3 text-xs">
              <Link
                href="https://github.com/kortix-ai/suna/blob/dev/packages/starter/templates/sales/sales.yaml"
                className="hover:text-foreground underline-offset-4 hover:underline"
              >
                {t('example')}
              </Link>
            </figcaption>
            <pre
              dir="ltr"
              className="overflow-x-auto px-4 py-5 text-left text-xs leading-relaxed sm:px-5"
            >
              <code>{SALES_EXCERPT}</code>
            </pre>
          </figure>
        </div>
      </section>

      <section className="flex flex-col gap-7 pb-16 lg:pb-24">
        <Heading title={t('processTitle')} />
        <Band>
          <ol className="grid divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {steps.map(({ icon: Icon, title, body }, i) => (
              <li key={title} className="bg-card flex flex-col gap-3 p-5 lg:p-8">
                <span
                  className="text-muted-foreground flex items-center gap-2 font-mono text-xs"
                  aria-hidden
                >
                  <Icon className="size-5" />
                  {i + 1}
                </span>
                <h3 className="text-base font-medium">{title}</h3>
                <p className="text-muted-foreground text-sm text-pretty">{body}</p>
              </li>
            ))}
          </ol>
        </Band>
      </section>

      <section className="px-8 pb-20 lg:px-28 lg:pb-24">
        <h2 className="text-foreground text-xl font-medium tracking-tight md:text-2xl">
          {t('faqTitle')}
        </h2>
        <div className="mt-5 max-w-3xl divide-y border-y">
          {faq.map(([question, answer]) => (
            <details key={question} className="py-4">
              <summary className="cursor-pointer text-sm font-medium">{question}</summary>
              <p className="text-muted-foreground mt-3 text-sm text-pretty">{answer}</p>
            </details>
          ))}
        </div>
        <p className="text-muted-foreground mt-5 text-sm">
          {t('contact')}{' '}
          <Link href="/contact" className="text-foreground underline underline-offset-4">
            {t('contactLink')}
          </Link>
        </p>
      </section>
    </PageFrame>
  );
}
