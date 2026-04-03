# Report Templates

This document defines the three report types available for transcript-based report generation. Each template serves a distinct use case. Choose based on the source material and intended audience.

## Choosing the right template

| Source material | Recommended template | Why |
|----------------|---------------------|-----|
| Team meetings, standups, calls | **Meeting Minutes** | Captures decisions, action items, accountability |
| Strategy sessions, executive presentations | **Executive Briefing** | Distills key insights for busy decision-makers |
| Lectures, interviews, workshops, panels | **Narrative Report** | Preserves depth, chronological flow, and nuance |

If the user does not specify, infer the type from transcript content:
- References to "agenda", "action items", "next steps", attendee names → **Meeting Minutes**
- Short duration (< 15 min), focused topic → **Executive Briefing**
- Long duration, educational/exploratory content → **Narrative Report**

When in doubt, default to **Executive Briefing** — it works reasonably for most content.

---

## Template 1: Meeting Minutes

**Use case**: Formal record of meetings, calls, standups, retrospectives.
**Audience**: Meeting participants and stakeholders who need to know what was decided.
**Tone**: Professional, objective, concise. Third-person voice.

### Structure

```markdown
# [Meeting Title]

**Date**: [date of recording or generation date if unknown]
**Duration**: [estimated from transcript length]
**Source files**: [list of source media files]
**Participants**: [extract names mentioned in transcript, or "Not identified" if unclear]

## Executive Summary

[2-4 sentences capturing the purpose of the meeting and most important outcomes]

## Agenda / Topics Covered

1. [Topic 1 — brief label]
2. [Topic 2 — brief label]
3. [Topic 3 — brief label]

## Discussion Details

### [Topic 1]

[Summary of what was discussed. Include key points, different viewpoints expressed, and any data or figures mentioned. Attribute statements to speakers when identifiable.]

### [Topic 2]

[Same structure as above]

### [Topic 3]

[Same structure as above]

## Decisions Made

| # | Decision | Context |
|---|----------|---------|
| 1 | [What was decided] | [Brief context for why] |
| 2 | [What was decided] | [Brief context for why] |

## Action Items

| # | Action | Owner | Deadline |
|---|--------|-------|----------|
| 1 | [What needs to be done] | [Who, if mentioned] | [When, if mentioned] |
| 2 | [What needs to be done] | [Who, if mentioned] | [When, if mentioned] |

## Open Questions / Parking Lot

- [Questions raised but not resolved]
- [Topics deferred to future discussion]

## Next Steps

[Summary of what happens next, including any follow-up meetings mentioned]
```

### Detail level adjustments

- **Brief**: Executive Summary + Decisions + Action Items only. Skip Discussion Details.
- **Standard**: Full template as shown. Discussion Details are 2-3 sentences per topic.
- **Detailed**: Full template. Discussion Details are comprehensive, with attributed quotes.
- **Comprehensive**: Full template. Discussion Details include extensive context, all viewpoints, and verbatim key quotes.

---

## Template 2: Executive Briefing

**Use case**: Concise summary for leadership or stakeholders who need the essence without the detail.
**Audience**: Executives, managers, or anyone who needs a quick but thorough overview.
**Tone**: Direct, insight-driven, forward-looking. Prioritize "so what?" over "what happened."

### Structure

```markdown
# [Briefing Title]

**Date**: [date]
**Duration**: [estimated]
**Source files**: [list]
**Prepared for**: [audience, if known, otherwise omit this line]

## Bottom Line Up Front

[1-2 paragraphs: the single most important takeaway. What does the reader need to know and why does it matter? Lead with the conclusion, not the background.]

## Key Takeaways

1. **[Takeaway 1 headline]** — [1-2 sentence explanation]
2. **[Takeaway 2 headline]** — [1-2 sentence explanation]
3. **[Takeaway 3 headline]** — [1-2 sentence explanation]
[Up to 7 takeaways depending on detail level]

## Context and Background

[Brief paragraph setting the scene: what was the occasion, who was involved, what was the purpose. Only include what the reader needs to understand the takeaways.]

## Insights and Analysis

### [Insight area 1]

[What was notable about this area. What are the implications? Include supporting evidence from the transcript.]

### [Insight area 2]

[Same structure]

## Recommendations

1. **[Recommendation 1]** — [Rationale]
2. **[Recommendation 2]** — [Rationale]

## Risks and Concerns

- **[Risk 1]**: [Brief description and potential impact]
- **[Risk 2]**: [Brief description and potential impact]

[Omit this section if no risks or concerns were raised]
```

### Detail level adjustments

- **Brief**: Bottom Line Up Front + Key Takeaways only. 300-500 words total.
- **Standard**: Full template except Risks section is optional. 800-1,500 words.
- **Detailed**: Full template with deeper Insights section. 2,000-4,000 words.
- **Comprehensive**: Full template with extensive analysis, multiple insight areas, and supporting quotes. 4,000+ words.

---

## Template 3: Detailed Narrative Report

**Use case**: Comprehensive documentation of lectures, interviews, workshops, panels, training sessions, or any content-rich recording.
**Audience**: Anyone who needs to understand what was covered in depth without listening to the full recording.
**Tone**: Informative, structured, preserving the substance and flow of the original. Neutral analytical voice.

### Structure

```markdown
# [Report Title]

**Date**: [date]
**Duration**: [estimated]
**Source files**: [list]
**Subject**: [brief description of what was recorded]
**Speaker(s)**: [names if identifiable]

## Overview

[Comprehensive summary paragraph: what the recording covers, its purpose, key themes, and most important points. This should stand alone as a complete summary for someone who reads nothing else.]

## Key Themes

1. **[Theme 1]** — [one-sentence description]
2. **[Theme 2]** — [one-sentence description]
3. **[Theme 3]** — [one-sentence description]

## Detailed Coverage

### [Section 1: First major topic or chronological segment]

[Thorough coverage of what was discussed. Include:]
- Main points and arguments made
- Supporting evidence, data, or examples mentioned
- Notable quotes (use blockquotes for verbatim quotes)
- Different perspectives presented

> "[Verbatim or near-verbatim notable quote]"

[Transition to next section]

### [Section 2: Next major topic or segment]

[Same structure as above]

### [Section 3: Next major topic or segment]

[Same structure as above]

[Add as many sections as needed to cover the material]

## Key Quotes and Highlights

> "[Quote 1]" — [speaker, if known]

> "[Quote 2]" — [speaker, if known]

[Select 3-7 most impactful or representative quotes]

## Analysis and Observations

[Your analytical observations about the content:]
- What patterns or themes emerged
- What was emphasized vs. briefly touched on
- Any contradictions or tensions noted
- How different parts of the recording connect

## Conclusions

[Summary of the recording's main conclusions or final points. What was the net takeaway?]

## Appendix: Topic Index

| Topic | Section |
|-------|---------|
| [Topic keyword] | [Section name where it appears] |
| [Topic keyword] | [Section name where it appears] |

[This index helps readers find specific topics quickly]
```

### Detail level adjustments

- **Brief**: Overview + Key Themes + Conclusions. Omit Detailed Coverage, Quotes, Analysis, Appendix.
- **Standard**: Full template with moderate Detailed Coverage (summary paragraphs per section).
- **Detailed**: Full template with thorough Detailed Coverage including quotes and examples.
- **Comprehensive**: Full template with exhaustive coverage. Every significant point from the transcript is represented. Multiple quotes per section. Extensive analysis.

---

## General rules for all templates

1. **Language**: Generate the report in the same language and script as the source transcript, unless the user specifies otherwise.
2. **Accuracy**: Every claim must be grounded in the transcript. Do not invent or infer facts not present.
3. **Quotes**: When using direct quotes, they must be faithful to the transcript text. Use blockquote formatting.
4. **Adaptation**: Templates are guides, not rigid forms. Omit sections that don't apply. Add sections if the content warrants it. The goal is a useful document, not form-filling.
5. **Headings**: Use descriptive, content-specific headings — not generic labels like "Section 1".
6. **No filler**: Every sentence should convey information. Remove padding, throat-clearing, and generic statements.
