import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {PDFDocument} from '@cantoo/pdf-lib';
import {
  CODE_LANGUAGES,
  getSyntaxTokenClass,
  tokenizeCode,
  tokenizeCodeLine,
} from '../src/engines/syntaxHighlightEngine';
import {
  CALLOUT_KINDS,
  CALLOUT_PRESETS,
  SLASH_COMMANDS,
  convertBlockType,
  countClozesInBlocks,
  createNoteBlock,
  deleteBlock,
  duplicateBlock,
  exportBlocksToMarkdown,
  extractBlocksToc,
  filterSlashCommands,
  parseInlineRecallTokens,
  reorderBlocks,
  setAllTogglesCollapsed,
} from '../src/engines/noteBlocksEngine';
import {exportNoteBlocksStandalonePdf} from '../src/engines/noteBlocksPdfEngine';
import {
  exportNotebookToMarkdown,
  exportNotebookToPdf,
  searchStudyNotebooks,
} from '../src/engines/studyNotesEngine';
import {exportNotebookViewToPdf} from '../src/engines/notebookExportEngine';
import {computePayloadItemCounts} from '../src/engines/workingCopyDb';
import {
  DEFAULT_NOTEBOOK_THEME,
  EMPTY_NOTEBOOK_DOC_STATE,
} from '../src/utils/notebookTheme';
import type {CodeLanguage, StudyNotebook} from '../src/types/document';

let passed = 0;

async function runCheck(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`  PASS: ${name}`);
  } catch (err) {
    console.error(`  FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

async function main() {
  console.log('Running Run 4 Note Editor verification suite...');

  // -------------------------------------------------------------------------
  // 4A. Slash `/` menu, block operations, drag reorder & auto-indexed TOC
  // -------------------------------------------------------------------------
  await runCheck('4A-1: All required slash commands are registered and filterable', () => {
    const requiredCmds = [
      '/h1',
      '/h2',
      '/h3',
      '/callout',
      '/toggle',
      '/code',
      '/math',
      '/table',
      '/chart',
      '/image',
      '/checklist',
      '/quote',
      '/divider',
      '/columns',
      '/page-link',
    ];
    for (const cmd of requiredCmds) {
      assert.ok(
        SLASH_COMMANDS.some((s) => s.command === cmd),
        `Missing slash command: ${cmd}`
      );
    }
    // Both 2-column and 3-column options exist
    assert.ok(SLASH_COMMANDS.some((s) => s.id === 'columns-2' && s.columnCount === 2));
    assert.ok(SLASH_COMMANDS.some((s) => s.id === 'columns-3' && s.columnCount === 3));

    // Filter tests
    assert.equal(filterSlashCommands('').length, SLASH_COMMANDS.length);
    assert.ok(filterSlashCommands('/code').some((s) => s.blockType === 'code'));
    assert.ok(filterSlashCommands('quiz').some((s) => s.blockType === 'toggle'));
    assert.ok(
      filterSlashCommands('formula').some(
        (s) => s.blockType === 'callout' || s.blockType === 'math'
      )
    );
    assert.ok(filterSlashCommands('p.').some((s) => s.blockType === 'page-link'));
  });

  await runCheck('4A-2: Block creation, reorder, duplicate, convert, delete & auto-TOC', () => {
    const h1 = createNoteBlock('h1', {text: 'Chapter 1: Thermodynamics'});
    const h2 = createNoteBlock('h2', {text: 'First Law'});
    const h3 = createNoteBlock('h3', {text: 'Isobaric Processes'});
    const blankH2 = createNoteBlock('h2', {text: '   '});
    const para = createNoteBlock('paragraph', {
      text: 'Energy is conserved: {{dU = dQ - dW}}.',
    });

    const list = [h1, h2, h3, blankH2, para];
    const toc = extractBlocksToc(list);
    assert.equal(toc.length, 3, 'Blank headings should be excluded from TOC');
    assert.deepEqual(
      toc.map((t) => ({level: t.level, text: t.text})),
      [
        {level: 1, text: 'Chapter 1: Thermodynamics'},
        {level: 2, text: 'First Law'},
        {level: 3, text: 'Isobaric Processes'},
      ]
    );

    // Reorder: move para (index 4) to top (index 0)
    const reordered = reorderBlocks(list, 4, 0);
    assert.equal(reordered[0].id, para.id);
    assert.equal(reordered[1].id, h1.id);

    // Duplicate: creates distinct ID right after source
    const duplicated = duplicateBlock(reordered, para.id);
    assert.equal(duplicated.length, reordered.length + 1);
    assert.notEqual(duplicated[0].id, duplicated[1].id);
    assert.equal(duplicated[1].text, para.text);

    // Convert: paragraph -> callout -> toggle -> code -> columns -> checklist
    const asCallout = convertBlockType(duplicated[1], 'callout');
    assert.equal(asCallout.type, 'callout');
    assert.equal(asCallout.calloutKind, 'definition');
    assert.equal(asCallout.text, para.text);

    const asToggle = convertBlockType(asCallout, 'toggle');
    assert.equal(asToggle.type, 'toggle');
    assert.ok(asToggle.toggleTitle);

    const asCode = convertBlockType(asToggle, 'code');
    assert.equal(asCode.type, 'code');
    assert.equal(asCode.codeLanguage, 'python');

    const asCols = convertBlockType(asCode, 'columns');
    assert.equal(asCols.type, 'columns');
    assert.equal(asCols.columns?.length, 2);

    const asChecklist = convertBlockType(para, 'checklist');
    assert.equal(asChecklist.type, 'checklist');
    assert.ok((asChecklist.checklistItems?.length ?? 0) >= 1);

    // Delete
    const afterDelete = deleteBlock(duplicated, duplicated[1].id);
    assert.equal(afterDelete.length, reordered.length);
  });

  // -------------------------------------------------------------------------
  // 4B. Toggle blocks (Quiz mode), inline cloze {{answer}} & Blur for recall
  // -------------------------------------------------------------------------
  await runCheck('4B-1: Toggle Quiz mode (Collapse all / Expand all) & inline cloze parser', () => {
    const t1 = createNoteBlock('toggle', {
      toggleTitle: 'What is Newton’s 2nd Law?',
      text: 'Force equals {{mass times acceleration}} (see [[p.14]]).',
    });
    const t2 = createNoteBlock('toggle', {
      toggleTitle: 'State Ohm’s Law',
      text: '**V = IR** where ==R== is {{resistance}} and `I` is current.',
    });
    const p1 = createNoteBlock('paragraph', {
      text: 'Recall {{mitochondria}} is the powerhouse of the cell.',
    });

    const collapsed = setAllTogglesCollapsed([t1, p1, t2], true);
    assert.equal(collapsed[0].collapsed, true);
    assert.equal(collapsed[2].collapsed, true);
    assert.equal(collapsed[1].type, 'paragraph');

    const expanded = setAllTogglesCollapsed(collapsed, false);
    assert.equal(expanded[0].collapsed, false);
    assert.equal(expanded[2].collapsed, false);

    // Parse inline recall tokens
    const tokens = parseInlineRecallTokens(
      'See **bold**, ==marked==, `code()`, {{cloze answer}}, and [[p.21]].'
    );
    assert.ok(tokens.some((t) => t.kind === 'bold' && t.text === 'bold'));
    assert.ok(tokens.some((t) => t.kind === 'highlight' && t.text === 'marked'));
    assert.ok(tokens.some((t) => t.kind === 'code' && t.text === 'code()'));
    assert.ok(tokens.some((t) => t.kind === 'cloze' && t.text === 'cloze answer'));
    assert.ok(tokens.some((t) => t.kind === 'page-link' && t.pageNumber === 21));

    assert.equal(countClozesInBlocks([t1, p1, t2]), 3);
  });

  // -------------------------------------------------------------------------
  // 4C. All 6 Callouts & Vector PDF Export (standalone + Notebook View)
  // -------------------------------------------------------------------------
  await runCheck('4C-1: All 6 Callout kinds have light/dark styles and vector PDF RGB', () => {
    const expected = [
      'definition',
      'formula',
      'exam',
      'mistake',
      'example',
      'summary',
    ] as const;
    assert.deepEqual([...CALLOUT_KINDS], [...expected]);
    for (const kind of expected) {
      const preset = CALLOUT_PRESETS[kind];
      assert.ok(preset.label.length > 0);
      assert.ok(preset.surfaceClass.includes('dark:'));
      assert.ok(preset.borderClass.includes('dark:'));
      assert.ok(preset.titleClass.includes('dark:'));
      assert.equal(preset.pdfBgRgb.length, 3);
      assert.equal(preset.pdfBorderRgb.length, 3);
      assert.equal(preset.pdfAccentRgb.length, 3);
    }
  });

  await runCheck('4C-2: Vector Callout + Multi-block standalone PDF export succeeds cleanly', async () => {
    const checklistBlock = createNoteBlock('checklist', {text: 'Revise callouts'});
    checklistBlock.checklistItems = [
      {id: 'c1', text: 'Revise callouts', checked: true},
      {id: 'c2', text: 'Practice binary search', checked: false},
    ];

    const col2 = createNoteBlock('columns', {columnCount: 2});
    col2.columns = ['Left column notes', 'Right column notes'];
    const col3 = createNoteBlock('columns', {columnCount: 3});
    col3.columns = ['Col 1', 'Col 2', 'Col 3'];

    const blocks = [
      createNoteBlock('h1', {text: 'Algorithms & Systems'}),
      createNoteBlock('h2', {text: 'Core Callouts'}),
      ...CALLOUT_KINDS.map((kind) => ({
        ...createNoteBlock('callout', {
          calloutKind: kind,
          text: `Sample body for ${kind} with {{hidden fact}} and [[p.5]].`,
        }),
        calloutTitle: `${CALLOUT_PRESETS[kind].label} Card`,
      })),
      createNoteBlock('toggle', {
        toggleTitle: 'Quiz Question: Time complexity of Binary Search?',
        text: 'O(log n) on sorted arrays.',
      }),
      createNoteBlock('math', {text: '\\int_0^1 x^2 dx = 1/3'}),
      createNoteBlock('table', {}),
      createNoteBlock('chart', {}),
      checklistBlock,
      createNoteBlock('quote', {text: 'Simplicity is prerequisite for reliability.'}),
      createNoteBlock('divider', {}),
      col2,
      col3,
      createNoteBlock('page-link', {pageNumber: 7, text: 'Jump to derivation on Page 7'}),
      createNoteBlock('code', {
        codeLanguage: 'python',
        codeFilename: 'binary_search.py',
        text: 'def binary_search(arr, target):\n    lo, hi = 0, len(arr) - 1\n    return -1',
        expectedOutput: 'Index: 3',
      }),
    ];

    const pdfBytes = await exportNoteBlocksStandalonePdf({
      title: 'Run 4 Full Block Test',
      subject: 'Computer Science',
      date: '2026-12-14',
      blocks,
    });
    assert.ok(
      pdfBytes.byteLength > 2000,
      'Exported PDF should contain substantial vector content'
    );

    const loaded = await PDFDocument.load(pdfBytes);
    assert.ok(loaded.getPageCount() >= 1);

    // Check embedded Courier font reference in PDF
    const rawAscii = Buffer.from(pdfBytes).toString('latin1');
    assert.ok(
      rawAscii.includes('/Courier'),
      'Monospace Courier font must be embedded for code blocks'
    );
  });

  await runCheck('4C-3: StudyNotebook Markdown/PDF export & Notebook View PDF export include blocks', async () => {
    const nb: StudyNotebook = {
      id: 'nb-run4-1',
      docKey: 'doc-1',
      docName: 'CS101.pdf',
      title: 'Data Structures',
      subject: 'CS',
      date: '2026-12-14',
      template: 'blocks',
      font: 'normal',
      entries: [],
      blocks: [
        createNoteBlock('h1', {text: 'Binary Trees'}),
        {
          ...createNoteBlock('callout', {
            calloutKind: 'formula',
            text: 'A binary tree of height h has at most 2^(h+1) - 1 nodes.',
          }),
          calloutTitle: 'Max Nodes',
        },
        createNoteBlock('code', {
          codeLanguage: 'cpp',
          codeFilename: 'tree.cpp',
          text: 'struct Node { int val; Node* left; Node* right; };',
          expectedOutput: 'Height = 4',
        }),
      ],
      summary: 'Trees enable logarithmic search.',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const md = exportNotebookToMarkdown(nb);
    assert.ok(md.includes('# Binary Trees'));
    assert.ok(md.includes('[!EQ] Max Nodes'));
    assert.ok(md.includes('```cpp'));
    assert.ok(md.includes('Expected output'));

    const searchHits = searchStudyNotebooks([nb], 'logarithmic');
    assert.ok(searchHits.length >= 1);
    const blockHits = searchStudyNotebooks([nb], 'struct Node');
    assert.ok(blockHits.length >= 1);

    const nbPdf = await exportNotebookToPdf(nb);
    const loadedNbPdf = await PDFDocument.load(nbPdf);
    assert.ok(loadedNbPdf.getPageCount() >= 1);

    // Notebook View export with notebookPageBlocks
    const docState = {
      ...EMPTY_NOTEBOOK_DOC_STATE,
      notebookPageBlocks: {
        1: [
          {
            ...createNoteBlock('callout', {
              calloutKind: 'exam',
              text: 'Memorize complexity bounds.',
            }),
            calloutTitle: 'Exam Important',
          },
          createNoteBlock('code', {
            codeLanguage: 'sql',
            codeFilename: 'query.sql',
            text: 'SELECT name, COUNT(*) FROM students GROUP BY name;',
            expectedOutput: '12 rows',
          }),
        ],
      },
    };
    const reflowPdf = await exportNotebookViewToPdf({
      docName: 'CS101.pdf',
      pages: [
        {
          pageNumber: 1,
          pageWidth: 595,
          pageHeight: 842,
          reflowable: true,
          blocks: [
            {
              id: 'b1',
              kind: 'paragraph',
              text: 'Original reflowed paragraph text.',
              lang: 'en',
              yTop: 80,
            },
          ],
          hiddenChrome: [],
          spans: [],
          flattenedText: 'Original reflowed paragraph text.',
          imageCount: 0,
          charCount: 34,
        },
      ],
      theme: DEFAULT_NOTEBOOK_THEME,
      docState,
      stylusStrokes: [],
    });
    const loadedReflow = await PDFDocument.load(reflowPdf);
    assert.ok(loadedReflow.getPageCount() >= 1);
    const reflowRaw = Buffer.from(reflowPdf).toString('latin1');
    assert.ok(
      reflowRaw.includes('/Courier'),
      'Notebook View export should embed Courier for code blocks'
    );

    // Working copy item count tracks both notebookPageBlocks and studyNotebook.blocks
    const counts = computePayloadItemCounts({
      notebookDocState: docState,
      studyNotebooks: [nb],
    });
    assert.ok(counts.notes >= 5, `Expected >= 5 counted note items, got ${counts.notes}`);
  });

  // -------------------------------------------------------------------------
  // 4D. Offline Syntax Highlighting (all 10 languages, lossless tokenization)
  // -------------------------------------------------------------------------
  await runCheck('4D-1: Offline syntax highlighter supports all 10 languages accurately & losslessly', () => {
    const requiredLangs: CodeLanguage[] = [
      'c',
      'cpp',
      'python',
      'java',
      'javascript',
      'typescript',
      'sql',
      'html',
      'css',
      'bash',
    ];
    for (const lang of requiredLangs) {
      assert.ok(
        CODE_LANGUAGES.some((l) => l.id === lang),
        `Missing language definition: ${lang}`
      );
    }

    const samples: Record<CodeLanguage, {code: string; expectKinds: string[]}> = {
      c: {
        code: '#include <stdio.h>\nint main() { return 0; } // end',
        expectKinds: ['keyword', 'type', 'function', 'number', 'comment'],
      },
      cpp: {
        code: 'std::vector<int> nums = {1, 2, 3};\n// fast loop\nauto sum = 0;',
        expectKinds: ['type', 'number', 'comment', 'keyword'],
      },
      python: {
        code: 'def fib(n):\n    # base case\n    return n if n <= 1 else fib(n - 1)',
        expectKinds: ['keyword', 'function', 'comment', 'number'],
      },
      java: {
        code: 'public class Main { String s = "hi"; int x = 42; }',
        expectKinds: ['keyword', 'type', 'string', 'number'],
      },
      javascript: {
        code: 'const greet = (name) => `Hello ${name}`; // JS',
        expectKinds: ['keyword', 'string', 'comment'],
      },
      typescript: {
        code: 'interface User { id: number; name: string; }\nexport const ok: boolean = true;',
        expectKinds: ['keyword', 'type'],
      },
      sql: {
        code: 'SELECT id, name FROM users WHERE score >= 90; -- top',
        expectKinds: ['keyword', 'number', 'comment'],
      },
      html: {
        code: '<!-- note --><div class="card">Hello</div>',
        expectKinds: ['comment', 'tag', 'attr', 'string'],
      },
      css: {
        code: '.note-card { color: #D93025; padding: 12px; } /* box */',
        expectKinds: ['property', 'number', 'comment'],
      },
      bash: {
        code: '#!/bin/bash\nexport COUNT=5\necho "Value: $COUNT"',
        expectKinds: ['comment', 'keyword', 'number', 'string'],
      },
    };

    for (const lang of requiredLangs) {
      const {code, expectKinds} = samples[lang];
      const lines = code.split('\n');
      const tokenized = tokenizeCode(code, lang);
      assert.equal(tokenized.length, lines.length, `${lang}: line count mismatch`);

      // Exact lossless round-trip on every line
      for (let i = 0; i < lines.length; i++) {
        const joined = tokenized[i].map((t) => t.text).join('');
        assert.equal(joined, lines[i], `${lang} line ${i + 1} lost characters`);
      }

      const foundKinds = new Set(tokenized.flat().map((t) => t.kind));
      for (const expectedKind of expectKinds) {
        assert.ok(
          foundKinds.has(expectedKind as never),
          `${lang}: expected token kind "${expectedKind}", got [${[...foundKinds].join(', ')}]`
        );
      }
    }

    // Token classes exist for light & dark themes
    assert.ok(getSyntaxTokenClass('keyword').includes('dark:'));
    assert.ok(getSyntaxTokenClass('string').includes('dark:'));

    // Single line helper sanity
    const single = tokenizeCodeLine('return 42;', 'javascript');
    assert.equal(single.map((t) => t.text).join(''), 'return 42;');
  });

  // -------------------------------------------------------------------------
  // Static UI, Accessibility, Wiring & Offline Constraints Verification
  // -------------------------------------------------------------------------
  await runCheck('4E: UI wiring, design constitution & offline safety checks', () => {
    const editorSrc = fs.readFileSync(
      path.resolve('src/components/NoteBlockEditor.tsx'),
      'utf8'
    );
    const notesPanelSrc = fs.readFileSync(
      path.resolve('src/components/StudyNotesPanel.tsx'),
      'utf8'
    );
    const nbPageSrc = fs.readFileSync(
      path.resolve('src/components/NotebookReflowPage.tsx'),
      'utf8'
    );
    const readerSrc = fs.readFileSync(
      path.resolve('src/components/PdfReader.tsx'),
      'utf8'
    );

    // NoteBlockEditor UI features
    assert.ok(editorSrc.includes('GripVertical'), 'Drag handle icon present');
    assert.ok(editorSrc.includes('Quiz: Collapse all'), 'Quiz collapse all control present');
    assert.ok(editorSrc.includes('Expand all'), 'Expand all control present');
    assert.ok(editorSrc.includes('Blur for recall'), 'Blur for recall toggle present');
    assert.ok(editorSrc.includes('Reveal all'), 'Reveal all button present');
    assert.ok(editorSrc.includes('Hide all'), 'Hide all button present');
    assert.ok(editorSrc.includes('Expected output'), 'Code expected output box present');
    assert.ok(editorSrc.includes('Copy'), 'Code copy button present');
    assert.ok(editorSrc.includes('Convert to'), 'Block convert action present');
    assert.ok(editorSrc.includes('Duplicate'), 'Block duplicate action present');
    assert.ok(editorSrc.includes('Contents ('), 'Auto-indexed TOC present');

    // Frontend design constitution: zero border-l-4 thick left stripe
    assert.ok(!editorSrc.includes('border-l-4'), 'No border-l-4 thick accent stripes');

    // Wiring checks
    assert.ok(notesPanelSrc.includes('NoteBlockEditor'), 'StudyNotesPanel renders NoteBlockEditor');
    assert.ok(notesPanelSrc.includes("id: 'blocks'"), 'Blocks template registered in StudyNotesPanel');
    assert.ok(nbPageSrc.includes('NoteBlockEditor'), 'NotebookReflowPage renders NoteBlockEditor');
    assert.ok(nbPageSrc.includes('notebookPageBlocks'), 'NotebookReflowPage persists notebookPageBlocks');
    assert.ok(readerSrc.includes('onJumpToPage={goToPage}'), 'PdfReader forwards onJumpToPage');

    // Offline / zero-forbidden-API check across all Run 4 files
    const run4Files = [
      'src/engines/syntaxHighlightEngine.ts',
      'src/engines/noteBlocksEngine.ts',
      'src/engines/noteBlocksPdfEngine.ts',
      'src/components/NoteBlockEditor.tsx',
    ];
    for (const rel of run4Files) {
      const content = fs.readFileSync(path.resolve(rel), 'utf8');
      assert.ok(!content.includes('window.alert'), `${rel} must not use window.alert`);
      assert.ok(!content.includes('window.confirm'), `${rel} must not use window.confirm`);
      assert.ok(!content.includes('window.open'), `${rel} must not use window.open`);
      assert.ok(
        !content.includes('dangerouslySetInnerHTML'),
        `${rel} must not use dangerouslySetInnerHTML`
      );
      assert.ok(!content.includes('https://'), `${rel} must contain zero hardcoded https:// URLs`);
    }

    // Markdown export helper sanity
    const mdOut = exportBlocksToMarkdown([
      createNoteBlock('h1', {text: 'Intro'}),
      createNoteBlock('page-link', {pageNumber: 3, text: 'Diagram'}),
    ]);
    assert.ok(mdOut.includes('# Intro'));
    assert.ok(mdOut.includes('[[p.3]]'));
  });

  if (process.exitCode && process.exitCode !== 0) {
    console.error(`\nRun 4 verification finished with failures (${passed} passed).`);
    process.exit(1);
  }
  console.log(`\nAll ${passed} Run 4 Note Editor verification checks passed.`);
}

void main();
