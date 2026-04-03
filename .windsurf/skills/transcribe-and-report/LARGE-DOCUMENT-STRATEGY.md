# Large Document Generation Strategy

When transcripts are long (≥ 10,000 words), generating the entire report in a single LLM pass risks truncation, loss of detail, and shallow coverage. This document describes the segmented generation approach to produce high-quality reports of any length.

## Core principle

**Divide and conquer**: Generate each major report section independently, giving each section the full attention of the LLM, then assemble the sections into a coherent document.

## When to use segmented generation

Run `estimate-detail-level.js` to get the recommended segment count:

| Transcript words | Recommended segments | Approach |
|-----------------|---------------------|----------|
| < 10,000 | 1 | Single-pass generation |
| 10,000–20,000 | 2–3 | Segmented |
| 20,000–40,000 | 3–5 | Segmented |
| 40,000–80,000 | 5–8 | Segmented |
| > 80,000 | 8–12 | Segmented with sub-sections |

## Step-by-step procedure

### Phase 1: Create the outline

Before generating any content, create a complete report outline based on the full transcript.

1. Read the entire combined transcript
2. Identify the major topics, themes, and structural boundaries
3. Write a detailed outline with:
   - All section headings and subheadings
   - 1-2 sentence summary of what each section will cover
   - Approximate word count target for each section
   - Which portions of the transcript are relevant to each section

Save the outline to `./reports/outline.md`.

**This outline is the single source of truth** for the rest of the generation process. It ensures:
- No content is duplicated across sections
- No content is omitted
- The document has a coherent narrative arc

### Phase 2: Divide the transcript

Split the transcript into segments that align with the outline sections:

1. For each outline section, identify the transcript passages that are relevant
2. A transcript passage may be relevant to multiple sections (e.g., a quote relevant to both "Discussion" and "Key Quotes")
3. Create a mapping: `section → [transcript line ranges]`

**Important**: Segments should overlap slightly at boundaries (1-2 sentences) to preserve context continuity, but the generated content must not duplicate.

### Phase 3: Generate sections individually

For each section in the outline, generate the content with this prompt structure:

```
Context: You are writing section [N] of [total] of a [report-type] report.

DOCUMENT OUTLINE (for context on what comes before and after this section):
[paste the full outline]

THIS SECTION'S ASSIGNMENT:
- Section title: [title]
- Target word count: [count]
- What to cover: [from outline]

RELEVANT TRANSCRIPT PORTION:
[paste the relevant transcript segment]

PREVIOUS SECTION'S LAST PARAGRAPH (for transition continuity):
[paste last paragraph of previously generated section, or "This is the first section" if first]

Instructions:
- Write ONLY this section, including its heading
- Start with a smooth transition from the previous section (except for the first section)
- Stay within the target word count ± 20%
- Cover all points listed in the assignment
- Do not include content assigned to other sections
- Use the same language and script as the transcript
- Follow the template structure from the report type
```

### Phase 4: Assemble and review

1. Concatenate all generated sections in order
2. Add the document header (title, date, metadata)
3. Review the assembled document for:
   - **Duplicated content**: If two sections repeat the same point, edit one to remove the duplicate
   - **Missing transitions**: If section boundaries feel abrupt, add a transition sentence
   - **Heading consistency**: Ensure heading levels are correct (## for major, ### for sub)
   - **Completeness**: Cross-reference with the outline — is everything covered?
4. Save the final document

### Phase 5: Generate front matter

After all body sections are complete, generate the front-matter sections that require knowledge of the whole document:

- **Executive Summary / Overview**: Write this LAST, summarizing the completed report
- **Key Takeaways / Key Themes**: Extract from the completed body sections
- **Table of Contents**: Generate from the final heading structure (if applicable)

This ensures the summary accurately reflects the actual content.

## Token budget management

Each section generation should target:
- **Input**: ~4,000-6,000 words of transcript context + outline + instructions ≈ 6,000-8,000 tokens
- **Output**: ~500-2,000 words per section ≈ 700-3,000 tokens

This stays well within typical LLM context windows and output limits.

## Handling very long transcripts (> 80,000 words)

For extremely long recordings (4+ hours):

1. First create a **hierarchical outline**: major sections with sub-sections
2. Generate sub-sections individually (not just sections)
3. After generating all sub-sections for a major section, review and smooth transitions
4. Assemble major sections, then do a final coherence pass

## Quality checklist

Before finalizing a segmented report, verify:

- [ ] Every section from the outline is present in the final document
- [ ] No content is duplicated between sections
- [ ] Transitions between sections are smooth
- [ ] The executive summary / overview accurately reflects the body
- [ ] All quotes are traceable to the transcript
- [ ] The total word count is appropriate for the detail level
- [ ] Heading hierarchy is consistent
- [ ] Language and script are consistent throughout
