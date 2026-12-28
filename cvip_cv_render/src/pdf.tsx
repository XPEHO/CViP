/** PDF of a CV in the XPEHO template, drawn by Forme from the same view and tokens as the HTML page. */
import { renderDocument } from '@formepdf/core'
import { Document, Fixed, H1, H2, H3, Image, Page, Strong, Svg, Text, View } from '@formepdf/react'
import type { Style } from '@formepdf/react'
import type { ReactNode } from 'react'
import logoPng from '../assets/xpeho-logo.png'
import type { CvContact } from './cv-document.ts'
import { LABELS } from './cv-view.ts'
import type {
  CvView,
  ExperienceView,
  SectionView,
  TrainingCardView,
  TrainingEntryView,
} from './cv-view.ts'
import { CV_FONT_FAMILY, PDF_FONTS } from './fonts.ts'
import { escapeHtml } from './markdown.ts'
import type { MdBlock, MdRun } from './markdown.ts'
import { COLORS, COMPANY_FOOTER, CV_PAGE_TITLE, LOGO_AREA, SIZES as S } from './theme.ts'

/** Card frame: border and rounded corners; each card sets its padding and background. */
const card: Style = {
  borderWidth: S.card.border,
  borderColor: COLORS.border,
  borderRadius: S.card.radius,
}

/** Grey card (profile, tiles, AI expertise). */
const greyCard: Style = {
  ...card,
  paddingVertical: S.profile.paddingY,
  paddingHorizontal: S.profile.paddingX,
  backgroundColor: COLORS.card,
}

/** Vertical margins of a heading: Forme's large default `marginTop`/`marginBottom` win over `margin`. */
const headingMargins = (marginBottom = 0): Style => ({ marginTop: 0, marginBottom })

/** Number of dashes drawn for a dashed rule, enough for the widest card. */
const DASH_COUNT = 140

/** Dashed rule: Forme draws only solid borders, so the dashes are small boxes clipped to the width. */
const DashedRule = ({ color, marginBottom = 0 }: { color: string; marginBottom?: number }) => (
  <View
    style={{
      flexDirection: 'row',
      gap: 2.1,
      height: S.hairline,
      overflow: 'hidden',
      marginBottom,
    }}
  >
    {Array.from({ length: DASH_COUNT }, (_, i) => (
      <View
        key={i}
        style={{ flexShrink: 0, width: 2.1, height: S.hairline, backgroundColor: color }}
      />
    ))}
  </View>
)

/** Disc of a bullet, in points: like the browser's `disc` marker, centred on the x-height of the first line. */
const BULLET = { size: 2.6, left: 2.3, top: 4.6 } as const

/** Runs of a line: bold as `Strong`, italics in the italic face and the muted colour. */
const runs = (line: MdRun[]): ReactNode[] =>
  line.map((run, i) => {
    if (run.bold) return <Strong key={i}>{run.text}</Strong>
    return run.italic ? (
      <Text key={i} style={{ fontStyle: 'italic', color: COLORS.muted }}>
        {run.text}
      </Text>
    ) : (
      run.text
    )
  })

/**
 * Paragraphs and bullet lists of a Markdown text, spaced between them. Bullets are drawn as rows: a Forme list that
 * starts at the bottom of a page leaves an almost empty page behind it.
 */
const Blocks = ({ blocks, lead }: { blocks: MdBlock[]; lead?: string }) => (
  <>
    {blocks.map((block, i) => {
      const marginTop = i ? S.experience.paragraphGap : 0
      return block.type === 'paragraph' ? (
        <Text key={i} style={{ marginTop }}>
          {i === 0 && lead ? <Strong>{lead} </Strong> : null}
          {block.lines.flatMap((line, j) => (j === 0 ? runs(line) : ['\n', ...runs(line)]))}
        </Text>
      ) : (
        <View key={i} style={{ marginTop }}>
          {block.items.map((item, j) => (
            <View key={j} style={{ flexDirection: 'row', marginTop: j ? S.experience.itemGap : 0 }}>
              {/* Without flexShrink 0, a wrapping item squeezes the bullet column and shifts its text. */}
              <View
                style={{ width: S.experience.listIndent, flexShrink: 0, paddingLeft: BULLET.left }}
              >
                <View
                  style={{
                    marginTop: BULLET.top,
                    width: BULLET.size,
                    height: BULLET.size,
                    borderRadius: BULLET.size / 2,
                    backgroundColor: COLORS.text,
                  }}
                />
              </View>
              <Text style={{ flexShrink: 1 }}>{runs(item)}</Text>
            </View>
          ))}
        </View>
      )
    })}
  </>
)

/** Row of chips: a `Text` draws no background nor border, so each chip is a view. */
const Chips = ({ items }: { items: ReactNode[] }) => (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.chip.gap }}>
    {items.map((item, i) => (
      <View
        key={i}
        style={{
          paddingVertical: S.chip.paddingY,
          paddingHorizontal: S.chip.paddingX,
          borderWidth: S.card.border,
          borderColor: COLORS.border,
          borderRadius: S.chip.radius,
          backgroundColor: COLORS.card,
        }}
      >
        <Text
          style={{
            fontSize: S.chip.fontSize,
            lineHeight: S.chip.lineHeight,
            fontWeight: 700,
            color: COLORS.text,
          }}
        >
          {item}
        </Text>
      </View>
    ))}
  </View>
)

/** Colours of a training badge, by tone. */
const BADGE_TONES: Record<
  TrainingEntryView['badgeTone'],
  { borderColor: string; backgroundColor: string; color: string }
> = {
  degree: {
    borderColor: COLORS.degreeBorder,
    backgroundColor: COLORS.degreeTint,
    color: COLORS.degreeText,
  },
  language: {
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
    color: COLORS.languageText,
  },
  neutral: { borderColor: COLORS.border, backgroundColor: COLORS.card, color: COLORS.text },
}

/** Year or level badge of a training entry. */
const TrainingBadge = ({ entry }: { entry: TrainingEntryView }) => {
  const { color, ...frame } = BADGE_TONES[entry.badgeTone]
  return (
    <View
      style={{
        ...frame,
        paddingVertical: S.chip.paddingY,
        paddingHorizontal: S.training.badgePaddingX,
        borderWidth: S.card.border,
        borderRadius: S.chip.radius,
      }}
    >
      <Text
        style={{
          fontSize: S.training.badge,
          lineHeight: S.training.badgeLineHeight,
          fontWeight: 700,
          color,
        }}
      >
        {entry.badge?.label}
      </Text>
    </View>
  )
}

/**
 * Title of a card, in capitals and green, above its rule (dashed under a skill category, solid in the training
 * cards). Forme misplaces the padding and margins of a heading, so a view around it holds the space above the rule.
 */
const CardTitle = ({
  children,
  rule,
  fontSize,
  letterSpacing,
  lineHeight,
}: {
  children: string
  rule: 'dashed' | 'solid'
  fontSize: number
  letterSpacing: number
  lineHeight: number
}) => (
  <>
    <View style={{ paddingBottom: S.cardTitle.paddingBottom }}>
      <H3
        style={{
          ...headingMargins(),
          fontSize,
          lineHeight,
          fontWeight: 700,
          color: COLORS.brandText,
          textTransform: 'uppercase',
          letterSpacing,
        }}
      >
        {children}
      </H3>
    </View>
    {rule === 'dashed' ? (
      <DashedRule color={COLORS.dash} marginBottom={S.cardTitle.marginBottom} />
    ) : (
      <View
        style={{
          height: S.hairline,
          marginBottom: S.cardTitle.marginBottom,
          backgroundColor: COLORS.chip,
        }}
      />
    )}
  </>
)

/** Cards side by side, two per row. */
const TwoColumns = ({ children }: { children: ReactNode }) => (
  <View style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: S.card.gap }}>
    {children}
  </View>
)

/** XPEHO logo: the file unchanged, clipped to its visible area. */
const Logo = () => {
  const scale = S.logoWidth / LOGO_AREA.width
  return (
    <View
      style={{
        position: 'relative',
        overflow: 'hidden',
        width: S.logoWidth,
        height: LOGO_AREA.height * scale,
      }}
    >
      <Image
        src={`data:image/png;base64,${logoPng}`}
        alt="XPEHO"
        width={LOGO_AREA.fileSize * scale}
        height={LOGO_AREA.fileSize * scale}
        style={{ position: 'absolute', left: -LOGO_AREA.left * scale, top: -LOGO_AREA.top * scale }}
      />
    </View>
  )
}

/** Business engineer box. */
const Contact = ({ contact }: { contact: CvContact }) => (
  <View
    style={{
      ...card,
      borderRadius: S.chip.radius,
      paddingVertical: S.contact.paddingY,
      paddingHorizontal: S.contact.paddingX,
      backgroundColor: COLORS.card,
      alignItems: 'flex-end',
      fontSize: S.contact.fontSize,
      lineHeight: S.contact.lineHeight,
      color: COLORS.muted,
    }}
  >
    <Text>
      {LABELS.contact}
      {contact.name ? <Strong style={{ color: COLORS.ink }}> {contact.name}</Strong> : null}
    </Text>
    <Text>{[contact.email, contact.phone].filter(Boolean).join(' • ')}</Text>
  </View>
)

/** Experience card. */
const Experience = ({ experience, first }: { experience: ExperienceView; first: boolean }) => (
  <View
    wrap={false}
    style={{
      ...card,
      marginTop: first ? 0 : S.experience.gap,
      paddingVertical: S.card.padding,
      paddingHorizontal: S.card.paddingX,
    }}
  >
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: S.experience.headGap,
        marginBottom: S.experience.ruleGap,
        paddingBottom: S.experience.ruleGap,
        borderBottomWidth: S.hairline,
        borderBottomColor: COLORS.chip,
      }}
    >
      <View style={{ flexShrink: 1 }}>
        <H3
          style={{
            ...headingMargins(),
            fontSize: S.experience.title,
            lineHeight: S.experience.titleLineHeight,
            fontWeight: 700,
            color: COLORS.ink,
          }}
        >
          {experience.title}
        </H3>
        {experience.company ? (
          <Text
            style={{
              fontSize: S.experience.company,
              lineHeight: S.experience.companyLineHeight,
              fontWeight: 700,
              color: COLORS.brandText,
            }}
          >
            {experience.company}
          </Text>
        ) : null}
      </View>
      <View
        style={{
          alignSelf: 'flex-start',
          paddingVertical: S.experience.badgePaddingY,
          paddingHorizontal: S.chip.paddingX,
          borderRadius: S.chip.radius,
          backgroundColor: COLORS.chip,
        }}
      >
        <Text
          style={{
            fontSize: S.chip.fontSize,
            lineHeight: S.chip.lineHeight,
            fontWeight: 700,
            color: COLORS.muted,
          }}
        >
          {experience.period.start.label} – {experience.period.end?.label ?? LABELS.ongoing}
        </Text>
      </View>
    </View>
    <Blocks blocks={experience.description} />
    {experience.environment.length ? (
      <View style={{ marginTop: S.experience.paragraphGap + S.environment.marginTop }}>
        <DashedRule color={COLORS.border} marginBottom={S.environment.paddingTop} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.environment.gap }}>
          <Text style={{ fontSize: S.environment.label, fontWeight: 700, color: COLORS.subtle }}>
            {LABELS.environment}
          </Text>
          <View style={{ flexShrink: 1 }}>
            <Chips items={experience.environment} />
          </View>
        </View>
      </View>
    ) : null}
  </View>
)

/** Card of the training section. */
const TrainingCard = ({ training }: { training: TrainingCardView }) => (
  <View style={{ ...card, padding: S.card.paddingX }}>
    <CardTitle
      rule="solid"
      fontSize={S.training.title}
      letterSpacing={S.training.letterSpacing}
      lineHeight={S.body.lineHeight}
    >
      {training.title}
    </CardTitle>
    {training.entries.map((entry, i) => (
      <View key={i} style={{ marginTop: i ? S.training.entryGap : 0 }}>
        <View
          style={{ flexDirection: 'row', justifyContent: 'space-between', gap: S.training.headGap }}
        >
          <Text
            style={{
              flexShrink: 1,
              fontSize: S.training.entry,
              fontWeight: 700,
              color: COLORS.ink,
            }}
          >
            {entry.title}
          </Text>
          {entry.badge ? <TrainingBadge entry={entry} /> : null}
        </View>
        {entry.details ? (
          <Text
            style={{
              marginTop: S.training.detailsGap,
              fontSize: S.training.details,
              color: COLORS.muted,
            }}
          >
            {entry.details}
          </Text>
        ) : null}
      </View>
    ))}
  </View>
)

/** Content of a section, after its title (the experiences excepted). */
const SectionBody = ({ section }: { section: SectionView }) => {
  switch (section.kind) {
    case 'text':
      return (
        <View style={greyCard}>
          <Blocks blocks={section.body} />
        </View>
      )
    case 'skills':
      return (
        <TwoColumns>
          {section.groups.map((group) => (
            <View key={group.category} style={{ ...card, padding: S.card.padding }}>
              <CardTitle
                rule="dashed"
                fontSize={S.cardTitle.fontSize}
                letterSpacing={S.cardTitle.letterSpacing}
                lineHeight={1}
              >
                {group.category}
              </CardTitle>
              <Chips
                items={group.skills.map((skill) =>
                  skill.details ? (
                    <>
                      {skill.name}{' '}
                      <Text style={{ fontWeight: 400, color: COLORS.muted }}>{skill.details}</Text>
                    </>
                  ) : (
                    skill.name
                  ),
                )}
              />
            </View>
          ))}
        </TwoColumns>
      )
    case 'experiences':
      // Drawn by `Section`, card by card, so that a page break can fall between two cards.
      return null
    case 'training':
      return (
        <TwoColumns>
          {section.cards.map((training) => (
            <TrainingCard key={training.title} training={training} />
          ))}
        </TwoColumns>
      )
    case 'chips':
      return <Chips items={section.items} />
  }
}

/** Title of a section, in capitals with a green bar. */
const SectionTitle = ({ title }: { title: string }) => (
  <View
    style={{
      marginBottom: S.gap,
      paddingLeft: S.sectionTitle.barGap,
      borderLeftWidth: S.sectionTitle.bar,
      borderLeftColor: COLORS.brandBar,
    }}
  >
    <H2
      style={{
        ...headingMargins(),
        fontSize: S.sectionTitle.fontSize,
        lineHeight: S.sectionTitle.lineHeight,
        fontWeight: 700,
        color: COLORS.ink,
        textTransform: 'uppercase',
        letterSpacing: S.sectionTitle.letterSpacing,
      }}
    >
      {title}
    </H2>
  </View>
)

/**
 * Section with its title. A page break never separates the title from what follows: the experiences keep their
 * title with the first card and break between cards, the other sections move to the next page as a whole.
 */
const Section = ({ section }: { section: SectionView }) => {
  if (section.kind === 'experiences') {
    const [first, ...others] = section.experiences
    return (
      <View style={{ marginTop: S.sectionGap }}>
        <View wrap={false}>
          <SectionTitle title={section.title} />
          {first ? <Experience experience={first} first /> : null}
        </View>
        {others.map((experience, i) => (
          <Experience key={i} experience={experience} first={false} />
        ))}
      </View>
    )
  }
  return (
    <View wrap={false} style={{ marginTop: S.sectionGap }}>
      <SectionTitle title={section.title} />
      <SectionBody section={section} />
    </View>
  )
}

/** Width of an A4 page in points. */
const PAGE_WIDTH = 595.28

/**
 * Place of the watermark in the footer that covers the page from its top left corner. Measured, not computed: Forme
 * moves a drawing of the footer, and its rotated texts, by a constant distance.
 */
const WATERMARK_PLACE = { left: -295, top: -1206 }

/**
 * Drawing of the watermark: its text on two columns, whose rows alternate, over the whole page. Forme draws the text
 * of an SVG at 12 pt whatever the size of the drawing.
 */
const watermarkSvg = (text: string): string => {
  const { opacity, angle, left, columnGap, top, rowGap, rows } = S.watermark
  return Array.from({ length: rows * 2 }, (_, i) => {
    const column = i % 2
    const x = left + column * columnGap
    const y = top + (Math.floor(i / 2) + column / 2) * rowGap
    return `<text x="${x}" y="${y}" font-family="${CV_FONT_FAMILY}" fill="${COLORS.watermark}" opacity="${opacity}" transform="rotate(-${angle} ${x} ${y})">${escapeHtml(text)}</text>`
  }).join('')
}

/**
 * Watermark of a page, placed in its footer: Forme draws the footer last, so over the CV and its cards. One drawing
 * rather than texts: a screen reader meets one described figure per page. Forme's own `Watermark` is drawn once.
 */
const PageWatermark = ({ text }: { text: string }) => (
  <View style={{ position: 'absolute', ...WATERMARK_PLACE }}>
    {/* Flat: Forme pushes a drawing as high as the page out of it, and does not crop its content. */}
    <Svg width={PAGE_WIDTH} height={1} alt={`Filigrane : ${text}`} content={watermarkSvg(text)} />
  </View>
)

/** Forme document of a CV view. */
const CvDocumentPdf = ({ view, watermark }: { view: CvView; watermark: string | undefined }) => (
  <Document
    title={CV_PAGE_TITLE}
    author="XPEHO"
    lang="fr-FR"
    tagged
    fonts={PDF_FONTS}
    style={{
      fontFamily: CV_FONT_FAMILY,
      fontSize: S.body.fontSize,
      lineHeight: S.body.lineHeight,
      color: COLORS.text,
    }}
  >
    <Page size="A4" margin={[S.page.top, S.page.side, S.page.bottom, S.page.side]}>
      <Fixed position="footer">
        <View style={{ position: 'relative' }}>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              paddingTop: S.footer.paddingTop,
              borderTopWidth: S.hairline,
              borderTopColor: COLORS.border,
              fontSize: S.footer.fontSize,
              color: COLORS.subtle,
            }}
          >
            <Text>{COMPANY_FOOTER}</Text>
            <Text>
              Page {'{{pageNumber}}'} / {'{{totalPages}}'}
            </Text>
          </View>
          {watermark ? <PageWatermark text={watermark} /> : null}
        </View>
      </Fixed>

      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          gap: S.head.gap,
          paddingBottom: S.head.paddingBottom,
          borderBottomWidth: S.head.rule,
          borderBottomColor: COLORS.brandRule,
        }}
      >
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: S.photo.gap, flexShrink: 1 }}
        >
          {view.photoUrl ? (
            <Image
              src={view.photoUrl}
              alt=""
              width={S.photo.size}
              height={S.photo.size}
              style={{ borderRadius: S.photo.size / 2 }}
            />
          ) : null}
          <View style={{ flexShrink: 1 }}>
            <H1
              style={{
                ...headingMargins(),
                fontSize: S.name.fontSize,
                lineHeight: S.name.lineHeight,
                fontWeight: 700,
                color: COLORS.ink,
              }}
            >
              {view.name}
            </H1>
            {view.jobTitle ? (
              <Text
                style={{
                  marginTop: S.job.marginTop,
                  fontSize: S.job.fontSize,
                  lineHeight: S.job.lineHeight,
                  fontWeight: 700,
                  color: COLORS.brandText,
                }}
              >
                {view.jobTitle}
              </Text>
            ) : null}
            {view.subtitle ? (
              <Text
                style={{
                  marginTop: S.subtitle.marginTop,
                  fontSize: S.subtitle.fontSize,
                  color: COLORS.subtle,
                }}
              >
                {view.subtitle}
              </Text>
            ) : null}
          </View>
        </View>
        <View style={{ alignItems: 'flex-end', gap: S.contact.marginTop }}>
          <Logo />
          {view.contact ? <Contact contact={view.contact} /> : null}
        </View>
      </View>

      {view.summary.length ? (
        <View
          style={{
            ...greyCard,
            marginTop: S.gap,
            fontSize: S.profile.fontSize,
            lineHeight: S.profile.lineHeight,
          }}
        >
          <Blocks blocks={view.summary} lead={LABELS.summary} />
        </View>
      ) : null}

      {view.tiles.length ? (
        <View style={{ flexDirection: 'row', gap: S.tiles.gap, marginTop: S.gap }}>
          {view.tiles.map((tile, i) => (
            <View
              key={i}
              style={{
                ...card,
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                paddingVertical: S.tiles.paddingY,
                paddingHorizontal: S.tiles.paddingX,
                backgroundColor: COLORS.card,
                lineHeight: S.tiles.lineHeight,
              }}
            >
              <Text
                style={{
                  fontSize: S.tiles.value,
                  fontWeight: 700,
                  color: COLORS.brandText,
                  textAlign: 'center',
                }}
              >
                {tile.value}
              </Text>
              <Text
                style={{
                  marginTop: S.tiles.labelGap,
                  fontSize: S.tiles.label,
                  fontWeight: 700,
                  color: COLORS.muted,
                  textAlign: 'center',
                }}
              >
                {tile.label}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {view.sections.map((section) => (
        <Section key={section.id} section={section} />
      ))}
    </Page>
  </Document>
)

/** PDF bytes of a CV view, with a text repeated over every page if given. */
export const renderPdf = (view: CvView, watermark?: string): Promise<Uint8Array> =>
  renderDocument(<CvDocumentPdf view={view} watermark={watermark} />)
