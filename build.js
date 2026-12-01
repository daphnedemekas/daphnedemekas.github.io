#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const CONTENT_DIR = path.join(__dirname, 'content');
const POEMS_DIR = path.join(CONTENT_DIR, 'poems');
const ESSAYS_DIR = path.join(CONTENT_DIR, 'essays');
const PROSE_DIR = path.join(CONTENT_DIR, 'prose');
const IMAGES_DIR = path.join(__dirname, 'images');
const OUTPUT = path.join(__dirname, 'index.html');

// --- Helpers ---

function parseFrontmatter(raw) {
  const match = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) return { meta: {}, body: raw.trim() };
  const meta = {};
  match[1].split('\n').forEach(line => {
    const idx = line.indexOf(':');
    if (idx > -1) {
      const key = line.slice(0, idx).trim();
      const val = line.slice(idx + 1).trim();
      meta[key] = val;
    }
  });
  return { meta, body: match[2].trim() };
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function readContentDir(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(f => f.endsWith('.md'))
    .map(f => {
      const raw = fs.readFileSync(path.join(dir, f), 'utf-8');
      return { filename: f, ...parseFrontmatter(raw) };
    })
    .sort((a, b) => (Number(a.meta.order) || 99) - (Number(b.meta.order) || 99));
}

// --- Cache-busting: append a short content hash to asset URLs ---

function assetVersion(file) {
  const data = fs.readFileSync(path.join(__dirname, file));
  return require('crypto').createHash('md5').update(data).digest('hex').slice(0, 8);
}

// --- Poem rendering ---

function poemBodyToHtml(body) {
  // Split into stanzas by blank lines, then wrap each stanza in <p> with <br> for lines
  const stanzas = body.split(/\n\s*\n/).filter(s => s.trim());
  return stanzas
    .map(stanza => {
      const lines = stanza.split('\n').map(l => escapeHtml(l.trim())).filter(Boolean);
      return `            <p>${lines.join('<br>\n            ')}</p>`;
    })
    .join('\n');
}

function renderPoems(poems) {
  if (poems.length === 0) {
    return '        <p class="empty-state">No poems yet. Add .md files to content/poems/</p>';
  }
  return poems.map(poem => `
        <article class="poem">
          <h3 class="poem-title">${escapeHtml(poem.meta.title || 'Untitled')}</h3>
          <div class="poem-text">
${poemBodyToHtml(poem.body)}
          </div>
        </article>`).join('\n');
}

// --- Thought rendering ---

function thoughtBodyToHtml(body) {
  const lines = body.split('\n');
  let html = '';
  let inParagraph = false;
  let paragraphLines = [];

  function flushParagraph() {
    if (paragraphLines.length > 0) {
      const text = paragraphLines.join(' ')
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>')
        .replace(/\u201c/g, '&ldquo;').replace(/\u201d/g, '&rdquo;')
        .replace(/\u2014/g, '&mdash;').replace(/\u2019/g, '&rsquo;');
      html += `            <p>${text}</p>\n`;
      paragraphLines = [];
    }
  }

  for (const line of lines) {
    const trimmed = line.trim();

    if (trimmed.startsWith('## ')) {
      flushParagraph();
      const heading = escapeHtml(trimmed.slice(3));
      html += `            <h4>${heading}</h4>\n`;
    } else if (trimmed === '') {
      flushParagraph();
    } else {
      paragraphLines.push(trimmed);
    }
  }
  flushParagraph();
  return html;
}

function getPreviewText(body) {
  // Get first paragraph of plain text for the preview
  const lines = body.split('\n').filter(l => l.trim() && !l.trim().startsWith('##') && !l.trim().startsWith('$$'));
  const first = lines.slice(0, 3).join(' ').trim()
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1');
  // Trim to ~200 chars at word boundary
  if (first.length <= 200) return escapeHtml(first);
  return escapeHtml(first.slice(0, 200).replace(/\s+\S*$/, '')) + '&hellip;';
}

function renderThoughts(thoughts) {
  if (thoughts.length === 0) {
    return '        <p class="empty-state">No posts yet. Add .md files to content/thoughts/</p>';
  }
  return thoughts.map(t => {
    const slug = (t.meta.title || 'post').toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    const preview = getPreviewText(t.body);
    return `
        <article class="thought" id="${slug}">
          <div class="thought-header">
            <h3 class="thought-title">${escapeHtml(t.meta.title || 'Untitled')}</h3>
            <div class="thought-meta">
              <time class="thought-date">${escapeHtml(t.meta.date || '')}</time>
              <button class="thought-copy-icon" type="button" aria-label="Copy link to ${escapeHtml(t.meta.title || 'post')}" title="Copy link">
                <svg class="icon-copy" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                <svg class="icon-check" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>
              </button>
            </div>
          </div>
          <p class="thought-preview">${preview}</p>
          <div class="thought-body">
${thoughtBodyToHtml(t.body)}
          </div>
          <div class="thought-collapse"><button>Close</button></div>
        </article>`;
  }).join('\n');
}

// --- Research rendering ---

function formatInline(str) {
  return str
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');
}

function researchBodyToHtml(body) {
  const lines = body.split('\n');
  let html = '';
  let paragraphLines = [];

  let quoteLines = [];

  function flushQuote() {
    if (quoteLines.length > 0) {
      html += `            <blockquote><p>${formatInline(quoteLines.join(' '))}</p></blockquote>\n`;
      quoteLines = [];
    }
  }

  function flushParagraph() {
    flushQuote();
    if (paragraphLines.length > 0) {
      const text = paragraphLines.join(' ')
        .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>')
        .replace(/\u201c/g, '&ldquo;').replace(/\u201d/g, '&rdquo;')
        .replace(/\u2014/g, '&mdash;').replace(/\u2019/g, '&rsquo;')
        .replace(/\u2013/g, '&ndash;');
      html += `            <p>${text}</p>\n`;
      paragraphLines = [];
    }
  }

  for (const line of lines) {
    const trimmed = line.trim();

    // Interactive figure: [viz:name|Caption]
    const vizMatch = trimmed.match(/^\[viz:([a-z0-9-]+)(?:\|(.+))?\]$/);
    if (vizMatch) {
      flushParagraph();
      const caption = vizMatch[2] ? `<figcaption>${formatInline(vizMatch[2].trim())}</figcaption>` : '';
      html += `            <figure class="viz" data-viz="${vizMatch[1]}">${caption}</figure>\n`;
      continue;
    }

    // Blockquote: lines starting with "> "
    if (trimmed.startsWith('> ')) {
      if (paragraphLines.length) { const q = quoteLines; quoteLines = []; flushParagraph(); quoteLines = q; }
      quoteLines.push(trimmed.slice(2));
      continue;
    } else if (quoteLines.length) {
      flushQuote();
    }

    // Video embed: [video:filename.mov]
    const videoMatch = trimmed.match(/^\[video:(.+?)\]$/);
    if (videoMatch) {
      flushParagraph();
      const file = escapeHtml(videoMatch[1]);
      html += `            <div class="research-video">
              <video controls playsinline preload="metadata">
                <source src="media/${file}" type="video/quicktime">
                <source src="media/${file}" type="video/mp4">
              </video>
            </div>\n`;
      continue;
    }

    // Equation block: $$ ... $$ on its own line
    const eqMatch = trimmed.match(/^\$\$(.+)\$\$$/);
    if (eqMatch) {
      flushParagraph();
      const eq = escapeHtml(eqMatch[1].trim())
        .replace(/\^\{([^}]*)\}/g, '<sup>$1</sup>')
        .replace(/_\{([^}]*)\}/g, '<sub>$1</sub>')
        .replace(/\^(\w)/g, '<sup>$1</sup>')
        .replace(/_(\w)/g, '<sub>$1</sub>');
      html += `            <div class="equation">${eq}</div>\n`;
      continue;
    }

    if (trimmed.startsWith('## ')) {
      flushParagraph();
      const heading = escapeHtml(trimmed.slice(3));
      html += `            <h4>${heading}</h4>\n`;
    } else if (trimmed === '') {
      flushParagraph();
    } else {
      paragraphLines.push(trimmed);
    }
  }
  flushParagraph();
  return html;
}

function renderEssays(items) {
  if (items.length === 0) {
    return '        <p class="empty-state">No essays yet. Add .md files to content/essays/</p>';
  }
  return items.map(t => {
    const slug = (t.meta.title || 'post').toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    const preview = getPreviewText(t.body);
    return `
        <article class="thought" id="${slug}">
          <div class="thought-header">
            <h3 class="thought-title">${escapeHtml(t.meta.title || 'Untitled')}</h3>
            <div class="thought-meta">
              <time class="thought-date">${escapeHtml(t.meta.date || '')}</time>
              <button class="thought-copy-icon" type="button" aria-label="Copy link to ${escapeHtml(t.meta.title || 'post')}" title="Copy link">
                <svg class="icon-copy" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                <svg class="icon-check" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>
              </button>
            </div>
          </div>
          <p class="thought-preview">${preview}</p>
          <div class="thought-body">
${researchBodyToHtml(t.body)}
          </div>
          <div class="thought-collapse"><button class="thought-copy-link" type="button">Copy link</button><button class="thought-close" type="button">Close</button></div>
        </article>`;
  }).join('\n');
}

// --- Photo rendering ---

const PHOTOS_MANIFEST = path.join(CONTENT_DIR, 'photos.json');

function readPhotos() {
  // Use curated manifest if it exists, otherwise auto-scan
  if (fs.existsSync(PHOTOS_MANIFEST)) {
    const manifest = JSON.parse(fs.readFileSync(PHOTOS_MANIFEST, 'utf-8'));
    // Verify files exist
    return manifest.filter(entry => fs.existsSync(path.join(IMAGES_DIR, entry.file)));
  }
  if (!fs.existsSync(IMAGES_DIR)) return [];
  const exts = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif']);
  return fs.readdirSync(IMAGES_DIR)
    .filter(f => exts.has(path.extname(f).toLowerCase()))
    .sort()
    .map(f => ({ file: f, layout: '', group: '' }));
}

function renderPhotos(photos) {
  if (photos.length === 0) {
    return '        <p class="empty-state">Add images to the <code>images/</code> folder and rebuild.</p>';
  }
  return photos.map(photo => {
    const cls = photo.layout ? ` photo-${photo.layout}` : '';
    return `        <div class="photo-item${cls}">
          <img src="images/${escapeHtml(photo.file)}" alt="" loading="lazy">
        </div>`;
  }).join('\n');
}

// --- Build ---

const poems = readContentDir(POEMS_DIR);
const essays = readContentDir(ESSAYS_DIR);
const prose = readContentDir(PROSE_DIR);
const photos = readPhotos();

console.log(`Found ${poems.length} poems, ${essays.length} essays, ${prose.length} prose pieces, ${photos.length} photos`);

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Daphne Demekas</title>
  <meta name="description" content="AI researcher, writer, and thinker. Focused on aligning AI systems with human cognition, development, and flourishing.">
  <link rel="stylesheet" href="style.css?v=${assetVersion('style.css')}">
  <link rel="stylesheet" href="viz.css?v=${assetVersion('viz.css')}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;0,600;1,300;1,400;1,500&family=Inter:wght@300;400;500&display=swap" rel="stylesheet">
</head>
<body>

  <!-- Navigation -->
  <nav class="nav" id="nav">
    <a href="#home" class="nav-logo">Daphne Demekas</a>
    <button class="nav-toggle" id="navToggle" aria-label="Toggle menu">
      <span></span>
      <span></span>
    </button>
    <div class="nav-links" id="navLinks">
      <a href="#home" class="nav-link">Home</a>
      <a href="#about" class="nav-link">About</a>
      <a href="#essays" class="nav-link">Essays</a>
      <a href="#prose" class="nav-link">Prose</a>
      <a href="#photos" class="nav-link">Photos</a>
      <a href="#poetry" class="nav-link">Poetry</a>
    </div>
  </nav>

  <!-- Home -->
  <section id="home" class="section section-home">
    <div class="home-content">
      <h1 class="home-title">Daphne<br>Demekas</h1>
      <p class="home-subtitle">ML Engineer &middot; Researcher &middot; Writer</p>
      <div class="home-nav-grid">
        <a href="#about" class="home-card">
          <span class="home-card-label">About</span>
        </a>
        <a href="#essays" class="home-card">
          <span class="home-card-label">Essays</span>
        </a>
        <a href="#prose" class="home-card">
          <span class="home-card-label">Prose</span>
        </a>
        <a href="#photos" class="home-card">
          <span class="home-card-label">Photos</span>
        </a>
        <a href="#poetry" class="home-card">
          <span class="home-card-label">Poetry</span>
        </a>
      </div>
      <div class="home-contact">
        <a href="mailto:daphnedemekas@gmail.com">daphnedemekas@gmail.com</a>
        <div class="home-socials">
          <a href="https://github.com/daphnedemekas" target="_blank" rel="noopener">GitHub</a>
          <a href="https://uk.linkedin.com/in/daphne-demekas" target="_blank" rel="noopener">LinkedIn</a>
          <a href="https://x.com/daphwd" target="_blank" rel="noopener">Twitter</a>
          <a href="https://scholar.google.com/citations?hl=en&amp;user=oI6WRUUAAAAJ" target="_blank" rel="noopener">Google Scholar</a>
        </div>
      </div>
    </div>
  </section>

  <!-- About -->
  <section id="about" class="section section-about">
    <div class="container">
      <header class="section-header">
        <h2 class="section-title">About</h2>
      </header>

      <div class="about-intro">
        <div class="about-details">
          <p class="about-meta">San Francisco, CA &middot; <a href="mailto:daphnedemekas@gmail.com">daphnedemekas@gmail.com</a> &middot; <a href="https://x.com/daphwd" target="_blank" rel="noopener">Twitter</a></p>
        </div>
        <p class="about-summary">An AI researcher focused on aligning AI systems with human cognition, development, and flourishing. Recently worked with Emmett Shear at Softmax (an AI alignment company). Now I am cofounder of Mind at Large, an AI lab developing systems optimized for diverse measures of human wellbeing through connecting the brain, body and inner world.</p>
      </div>

      <div class="cv-section">
        <h3 class="cv-heading">Education</h3>
        <div class="cv-entry">
          <div class="cv-entry-header">
            <h4>M.Sc. in Computing (AI &amp; ML), First Class Honours</h4>
            <span class="cv-date">2020 &ndash; 2021</span>
          </div>
          <p class="cv-institution"><a href="https://www.imperial.ac.uk/computing/" target="_blank" rel="noopener">Imperial College London</a></p>
          <p class="cv-detail">Thesis: Multi-agent generative model of the spread of ideas on Twitter, using active inference agents</p>
          <p class="cv-detail cv-courses">Reinforcement Learning, Deep Learning, Machine Vision, NLP, Probabilistic Inference, Probabilistic Programming, Multi-agent Systems</p>
        </div>
        <div class="cv-entry">
          <div class="cv-entry-header">
            <h4>B.Sc. in Mathematics, First Class Honours</h4>
            <span class="cv-date">2017 &ndash; 2020</span>
          </div>
          <p class="cv-institution"><a href="https://www.ucl.ac.uk/maths/" target="_blank" rel="noopener">University College London</a></p>
          <p class="cv-detail cv-courses">Real and Complex Analysis, Probability &amp; Statistics, Stochastic Processes, Risk &amp; Decision Making, Financial Mathematics, Quantum Physics, Linear Algebra</p>
        </div>
      </div>

      <div class="cv-section">
        <h3 class="cv-heading">Current Work</h3>
        <div class="cv-entry">
          <div class="cv-entry-header">
            <h4>Founder &amp; CTO &mdash; Mind at Large</h4>
            <span class="cv-date">Jan 2026 &ndash; Present</span>
          </div>
          <ul class="cv-list">
            <li>Co-founded with George Deane, training foundation models on body and brain data</li>
            <li>Building a new wave of closed-loop wellbeing technology</li>
          </ul>
        </div>
        <div class="cv-entry">
          <div class="cv-entry-header">
            <h4>Visiting Scholar &mdash; <a href="https://humancompatible.ai/" target="_blank" rel="noopener">Center for Human-Compatible AI (CHAI)</a>, UC Berkeley</h4>
            <span class="cv-date">2026 &ndash; Present</span>
          </div>
          <ul class="cv-list">
            <li>Researching how generative AI assistance shapes human learning: when it scaffolds a person&rsquo;s own reasoning versus when it replaces it</li>
            <li>Leading a study comparing regular ChatGPT, ChatGPT Study Mode and no AI on reading, fractions and logic: how each affects people&rsquo;s ability to solve new problems on their own, how well they predict their own performance, and which mode they prefer when given the choice</li>
          </ul>
        </div>
        <div class="cv-entry">
          <div class="cv-entry-header">
            <h4>Community Member &mdash; <a href="https://www.southparkcommons.com/" target="_blank" rel="noopener">South Park Commons</a></h4>
            <span class="cv-date">Jan 2026 &ndash; Present</span>
          </div>
        </div>
      </div>

      <div class="cv-section">
        <h3 class="cv-heading">Peer-Reviewed Publications</h3>
        <ol class="pub-list">
          <li>Demekas, D. &amp; Deane, G. (2025). <a href="https://sciety.org/articles/activity/10.31234/osf.io/u8y6f_v1" target="_blank" rel="noopener">&ldquo;Recursive self-models and minimal phenomenal experience.&rdquo;</a>
            <span class="pub-desc">A computational architecture in which a policy that generates behavior is recursively coupled to a program model producing structured, executable explanations of it. The paper argues that minimal phenomenal experience arises when this self-modeling runs on simple, interoceptively focused programs rather than elaborate narratives.</span></li>
          <li>Olsen, D., et al. (2025). <a href="https://academic.oup.com/bioinformatics/article/41/Supplement_1/i449/8199346" target="_blank" rel="noopener">&ldquo;NEAR: Neural Embeddings for Amino Acid Relationships.&rdquo;</a> <em>Bioinformatics.</em>
            <span class="pub-desc">A lightweight neural model that computes per-residue embeddings and uses vector similarity search to filter protein sequences for homology, reaching higher accuracy and speed than HMMER&rsquo;s pre-filter while remaining far faster than large protein language models.</span></li>
          <li>Demekas, D., et al. (2023). <a href="https://link.springer.com/chapter/10.1007/978-3-031-47958-8_10" target="_blank" rel="noopener">&ldquo;An Analytical Model of Active Inference in the Iterated Prisoner&rsquo;s Dilemma.&rdquo;</a> <em>International Workshop on Active Inference (IWAI).</em>
            <span class="pub-desc">An analytically tractable model of two Bayesian active-inference agents playing the iterated Prisoner&rsquo;s Dilemma, deriving the conditions under which the system transitions between game-theoretic steady states and how those critical points depend on learning rate and reward.</span></li>
          <li>Heins, C., et al. (2023). <a href="https://link.springer.com/chapter/10.1007/978-3-031-28719-0_6" target="_blank" rel="noopener">&ldquo;Spin Glass Systems as Collective Active Inference.&rdquo;</a> <em>International Workshop on Active Inference (IWAI).</em>
            <span class="pub-desc">Shows that the collective dynamics of a class of active-inference agents is equivalent to sampling from a spin-glass system, so a suitably designed collective can implement Boltzmann-machine inference &mdash; an equivalence that proves fragile under small changes to the agents&rsquo; models or interactions.</span></li>
          <li>Albarracin, et al. (2022). <a href="https://www.mdpi.com/1099-4300/24/4/476" target="_blank" rel="noopener">&ldquo;Epistemic Communities Under Active Inference.&rdquo;</a> <em>Entropy.</em>
            <span class="pub-desc">An in silico active-inference model of confirmation bias that reproduces the formation of echo chambers on social networks, showing that once agents grow sufficiently certain of their beliefs they become very hard to move.</span></li>
          <li>Heins, C., Millidge, B., Demekas, D., et al. (2022). <a href="https://joss.theoj.org/papers/10.21105/joss.04098" target="_blank" rel="noopener">&ldquo;pymdp: A Python Library for Active Inference in Discrete State Spaces.&rdquo;</a> <em>Journal of Open Source Software.</em>
            <span class="pub-desc">An open-source Python library for building and simulating active-inference agents in discrete state spaces, providing modular tools for Bayesian inference and free-energy minimization.</span></li>
          <li>Demekas, D., et al. (2020). <a href="https://www.frontiersin.org/journals/computational-neuroscience/articles/10.3389/fncom.2020.00030/full" target="_blank" rel="noopener">&ldquo;An Investigation of the Free Energy Principle for Emotion Recognition.&rdquo;</a> <em>Frontiers in Computational Neuroscience.</em>
            <span class="pub-desc">A free-energy-principle framework for emotion recognition, proposing three waves of development: today&rsquo;s passive deep-learning classifiers, active-inference devices that elicit emotional responses, and reciprocal human&ndash;machine interactions in which both sides synchronize their generative models.</span></li>
        </ol>
      </div>

      <div class="cv-section">
        <h3 class="cv-heading">Awards</h3>
        <div class="cv-entry">
          <div class="cv-entry-header">
            <h4>The 2025 Computational Phenomenology of Pure Awareness Prize</h4>
          </div>
          <p class="cv-detail">Awarded to George Deane and Daphne Demekas for work on recursive self-models and minimal phenomenal experience &mdash; framing minimal phenomenal experience as a limit case within a computational architecture where a policy model generating behavior is recursively coupled to a program model explaining that behavior.</p>
        </div>
      </div>

      <div class="cv-section">
        <h3 class="cv-heading">Past Work</h3>
        <div class="cv-entry">
          <div class="cv-entry-header">
            <h4>Founding Engineer &mdash; <a href="https://softmax.com/" target="_blank" rel="noopener">Softmax</a></h4>
            <span class="cv-date">Sep 2023 &ndash; Jan 2026</span>
          </div>
          <ul class="cv-list">
            <li>Joined as third employee and wrote core technical stack</li>
            <li>Multi-agent reinforcement learning environment studying emergent coordination and alignment</li>
            <li>Co-led Cybernetics team designing experiments in agent learning and strategy development</li>
            <li>Deep RL at scale: policy training, curriculum design, and reward structure debugging</li>
          </ul>
        </div>
        <div class="cv-entry">
          <div class="cv-entry-header">
            <h4>Software Scientist &mdash; <a href="http://wheelerlab.org/" target="_blank" rel="noopener">Wheeler Lab</a>, University of Arizona</h4>
            <span class="cv-date">Jan 2023 &ndash; Aug 2024</span>
          </div>
          <ul class="cv-list">
            <li>NEAR (CNN-based protein homology detection) and DIPLOMAT (ML animal tracking and behavior analysis)</li>
            <li>Mentored Masters students; participated in research groups and literature reviews</li>
          </ul>
        </div>
        <div class="cv-entry">
          <div class="cv-entry-header">
            <h4>Research Associate (ML) &mdash; <a href="https://www.dcs.bbk.ac.uk/" target="_blank" rel="noopener">Birkbeck, University of London</a></h4>
            <span class="cv-date">May 2022 &ndash; Sep 2022</span>
          </div>
          <ul class="cv-list">
            <li>Fine-tuned diffusion models on the <a href="https://www.vam.ac.uk/" target="_blank" rel="noopener">Victoria &amp; Albert Museum</a> collection, in partnership between the V&amp;A and UC Berkeley</li>
            <li>Built an interactive platform and ran a hands-on museum workshop where visitors used it to generate AI images blending styles, eras, artists, and materials from across the collection</li>
          </ul>
        </div>
        <div class="cv-entry">
          <div class="cv-entry-header">
            <h4>Developer &mdash; <a href="https://www.networkscienceinstitute.org/" target="_blank" rel="noopener">Northeastern University, Network Science Institute</a></h4>
            <span class="cv-date">Jan 2022 &ndash; Jan 2023</span>
          </div>
          <ul class="cv-list">
            <li>Network simulations (Erd&#337;s-R&eacute;nyi and Watts-Strogatz models); modeled belief propagation in active inference agent networks</li>
            <li>First author on analytical model of Iterated Prisoner&rsquo;s Dilemma showing bounded-rational Bayesian agents recover optimal strategies</li>
            <li>Contributed mathematical derivations to work on active inference collectives as spin glass systems</li>
          </ul>
        </div>
        <div class="cv-entry">
          <div class="cv-entry-header">
            <h4>Software Engineer &mdash; <a href="https://www.9fin.com/" target="_blank" rel="noopener">9fin</a></h4>
            <span class="cv-date">Jan 2022 &ndash; Jan 2023</span>
          </div>
          <ul class="cv-list">
            <li>Backend engineering on fixed income asset information platform</li>
            <li>Built endpoints using AWS state machines, lambdas, SQL, and S3</li>
            <li>Computer vision and NLP: recommendation engine parsing PDF documents for legal team workflow optimization</li>
          </ul>
        </div>
        <div class="cv-entry">
          <div class="cv-entry-header">
            <h4>ML Engineer &mdash; <a href="https://www.nestedminds.org/" target="_blank" rel="noopener">Nested Minds</a></h4>
            <span class="cv-date">Jan 2021 &ndash; Jan 2022</span>
          </div>
          <ul class="cv-list">
            <li>Active inference startup from Karl Friston&rsquo;s theoretical neurobiology group at UCL</li>
            <li>Algorithm design, generative models, backend development, infrastructure, team leadership</li>
            <li>Huxley: AI diffusion algorithm for Duran Duran&rsquo;s &ldquo;Invisible&rdquo; music video</li>
            <li>Disney Autonomy: social interaction robot for theme park</li>
          </ul>
        </div>
      </div>
    </div>
  </section>

  <!-- Essays -->
  <section id="essays" class="section section-essays">
    <div class="container">
      <header class="section-header">
        <h2 class="section-title">Essays</h2>
      </header>
      <div class="thoughts-list">
${renderEssays(essays)}
      </div>
    </div>
  </section>

  <!-- Prose -->
  <section id="prose" class="section section-prose">
    <div class="container">
      <header class="section-header">
        <h2 class="section-title">Prose</h2>
      </header>
      <div class="thoughts-list">
${renderEssays(prose)}
      </div>
    </div>
  </section>

  <!-- Photos -->
  <section id="photos" class="section section-photos">
    <div class="container">
      <header class="section-header">
        <h2 class="section-title">Photos</h2>
      </header>
      <div class="photo-gallery" id="photoGallery">
${renderPhotos(photos)}
      </div>
    </div>
  </section>

  <!-- Poetry -->
  <section id="poetry" class="section section-poetry">
    <div class="container">
      <header class="section-header">
        <h2 class="section-title">Poetry</h2>
      </header>
      <div class="poems-grid">
${renderPoems(poems)}
      </div>
    </div>
  </section>

  <!-- Footer -->
  <footer class="footer">
    <div class="container footer-inner">
      <div class="footer-links">
        <a href="#home">Home</a>
        <a href="#about">About</a>
        <a href="#essays">Essays</a>
        <a href="#prose">Prose</a>
        <a href="#photos">Photos</a>
        <a href="#poetry">Poetry</a>
      </div>
      <div class="footer-contact">
        <a href="mailto:daphnedemekas@gmail.com">daphnedemekas@gmail.com</a>
        <span class="footer-divider">&middot;</span>
        <a href="https://github.com/daphnedemekas" target="_blank" rel="noopener">GitHub</a>
        <span class="footer-divider">&middot;</span>
        <a href="https://uk.linkedin.com/in/daphne-demekas" target="_blank" rel="noopener">LinkedIn</a>
        <span class="footer-divider">&middot;</span>
        <a href="https://x.com/daphwd" target="_blank" rel="noopener">Twitter</a>
      </div>
      <p class="footer-copy">&copy; 2026 Daphne Demekas</p>
    </div>
  </footer>

  <script src="script.js?v=${assetVersion('script.js')}"></script>
  <script src="viz.js?v=${assetVersion('viz.js')}"></script>
</body>
</html>`;

fs.writeFileSync(OUTPUT, html, 'utf-8');
console.log(`Built index.html (${(html.length / 1024).toFixed(1)} KB)`);
