/*
  File role: Handles shared site interactions, analytics, and article community UI.
  Project relation: Used by public pages and article pages across the site.
*/

const INSPIRE_ANALYTICS = {
  scriptLoaded: false,
  initialized: false,
  measurementId: "",
};

const INSPIRE_RUNTIME = {
  visitorToken: "",
};

const INSPIRE_TRACKED_SCROLL_THRESHOLDS = [25, 50, 75, 90];
const INSPIRE_READ_COMPLETE_SCROLL_THRESHOLD = 90;
const INSPIRE_READ_COMPLETE_MIN_ACTIVE_SECONDS = 30;

// Client-side length caps. These are a UX guard (fail fast, keep payloads
// sane before they hit the network) — not a substitute for server-side
// validation, which the backend is responsible for enforcing.
const INSPIRE_MAX_EMAIL_LENGTH = 200;
const INSPIRE_MAX_NAME_LENGTH = 100;
const INSPIRE_MAX_SUBJECT_LENGTH = 200;
const INSPIRE_MAX_MESSAGE_LENGTH = 5000;

function getSiteConfig() {
  return window.INSPIRE_SITE_CONFIG || {};
}

function getPageStrings() {
  const defaults = {
    subscribe: {
      missingEmail: "Please enter your email address.",
      invalidEmail: "Please enter a valid email address.",
      emailTooLong: "Please use a shorter email address.",
      endpointMissing: "Subscription endpoint is not configured yet.",
      submitting: "Saving your subscription...",
      failed: "Subscription failed. Please try again.",
      success: "Subscription received.",
      submitLabel: "Subscribe",
    },
    contact: {
      missingName: "Please enter your name.",
      nameTooLong: "Please use a shorter name.",
      invalidEmail: "Please enter a valid email address.",
      emailTooLong: "Please use a shorter email address.",
      shortMessage: "Please enter a message with a bit more detail.",
      messageTooLong: "Please keep your message under 5000 characters.",
      endpointMissing: "Contact endpoint is not configured yet.",
      submitting: "Sending your message...",
      failed: "Message failed to send. Please try again.",
      success: "Your message is on its way.",
      submitLabel: "Send",
    },
    meta: {
      locale: "en-US",
      lastUpdatedPrefix: "Last updated at",
      skipToContent: "Skip to main content",
    },
    community: {
      like: "Like this article",
      liked: "Liked",
      commentButton: "Comment",
      likeError: "Unable to update your like right now.",
    },
  };

  const pageConfig = window.INSPIRE_PAGE_CONFIG || {};
  const pageStrings = pageConfig.strings || {};

  return {
    subscribe: { ...defaults.subscribe, ...(pageStrings.subscribe || {}) },
    contact: { ...defaults.contact, ...(pageStrings.contact || {}) },
    meta: { ...defaults.meta, ...(pageStrings.meta || {}) },
    community: { ...defaults.community, ...(pageStrings.community || {}) },
  };
}

function getMeasurementId() {
  const config = getSiteConfig();
  const measurementId = typeof config.gaMeasurementId === "string"
    ? config.gaMeasurementId.trim()
    : "";
  return measurementId && measurementId !== "G-XXXXXXXXXX" ? measurementId : "";
}

function isArticlePage() {
  return Boolean(document.querySelector(".article-shell"));
}

function getArticleMetadata() {
  if (!isArticlePage()) {
    return null;
  }

  const title = (document.querySelector(".article-page-title")?.textContent || "").trim();
  const pathMatch = window.location.pathname.match(/\/posts\/(explained|ideas)\/(en|nl)\/([^/]+)\.html$/i);
  const typeDirectory = pathMatch ? pathMatch[1].toLowerCase() : "";
  const articleType = typeDirectory === "explained" ? "explained" : "learned";
  const articleLanguage = pathMatch ? pathMatch[2].toLowerCase() : ((document.documentElement.lang || "en").toLowerCase());
  const articleSlug = pathMatch ? pathMatch[3] : window.location.pathname.split("/").pop()?.replace(/\.html$/, "") || "";

  return {
    article_slug: articleSlug,
    article_path: window.location.pathname,
    article_title: title,
    article_language: articleLanguage,
    article_type: articleType,
  };
}

function getSharedContactSectionCopy() {
  const language = (window.INSPIRE_PAGE_CONFIG?.language || document.documentElement.lang || "en").toLowerCase();

  return language.startsWith("nl") ? {
    title: "Contact",
    articleTitle: "Wat denk jij?",
    explained: "Onderwerp voorstellen",
    idea: "Idee delen",
    message: "Gewoon dag zeggen",
    reply: "Reageren op dit verhaal",
    namePlaceholder: "Je naam",
    emailPlaceholder: "Je e-mailadres",
    subjectPlaceholder: "Onderwerp",
    messagePlaceholder: "Je bericht",
    submitLabel: "Verstuur",
  } : {
    title: "Contact",
    articleTitle: "What do you think?",
    explained: "Suggest a topic",
    idea: "Share an idea",
    message: "Just say hello",
    reply: "Reply to this story",
    namePlaceholder: "Your name",
    emailPlaceholder: "Your email address",
    subjectPlaceholder: "Subject",
    messagePlaceholder: "Your message",
    submitLabel: "Send",
  };
}

function buildContactPrompt(basePrompt, articleMetadata) {
  if (!articleMetadata) {
    return basePrompt;
  }

  return `${basePrompt}%0A%0AArticle: ${escapeHtml(articleMetadata.article_title)}%0ALink: ${escapeHtml(window.location.pathname)}%0A`;
}

function buildSharedContactSectionHtml(options = {}) {
  const copy = getSharedContactSectionCopy();
  const language = (window.INSPIRE_PAGE_CONFIG?.language || document.documentElement.lang || "en").toLowerCase();
  const isDutch = language.startsWith("nl");
  const sectionId = options.sectionId || "contact";
  const extraClass = options.extraClass ? ` ${options.extraClass}` : "";
  const articleMetadata = options.articleMetadata || null;
  const subjectValue = articleMetadata
    ? `Reply to article: ${escapeHtml(articleMetadata.article_title)}`
    : "";

  const explainedSubject = isDutch ? "Voorstel onderwerp om uit te leggen" : "Topic to explain suggestion";
  const explainedPrompt = isDutch
    ? "Hallo Tuur,%0A%0AIk wil dat je dit onderwerp uitlegt:%0A%0AOnderwerp:%0AWaarom het verwarrend of interessant is:%0ARelevante links of context:%0A"
    : "Hi Tuur,%0A%0AI'd like you to explain this topic:%0A%0ATopic:%0AWhy it's confusing or interesting:%0ARelevant links or context:%0A";

  const ideaSubject = isDutch ? "Voorstel onderwerp of idee" : "Topic or idea suggestion";
  const ideaPrompt = isDutch
    ? "Hallo Tuur,%0A%0AIk wil dit onderwerp of idee delen:%0A%0AOnderwerp:%0AWaarom het belangrijk is:%0ARelevante links of context:%0A"
    : "Hi Tuur,%0A%0AI want to share this topic or idea:%0A%0ATopic:%0AWhy it matters:%0AUseful links or context:%0A";

  const helloSubject = isDutch ? "Hallo Tuur" : "Hello Tuur";
  const helloPrompt = isDutch ? "Hallo Tuur,%0A%0A" : "Hi Tuur,%0A%0A";
  const articleReplyPrompt = isDutch
    ? `Hallo Tuur,%0A%0AIk reageer op dit artikel:%0A${escapeHtml(articleMetadata?.article_title || "")}%0A${escapeHtml(window.location.pathname)}%0A%0AMijn gedachten:%0A`
    : `Hi Tuur,%0A%0AI'm responding to this article:%0A${escapeHtml(articleMetadata?.article_title || "")}%0A${escapeHtml(window.location.pathname)}%0A%0AMy thoughts:%0A`;

  return `
    <section class="contact${extraClass}" id="${sectionId}">
      <h2>${articleMetadata ? copy.articleTitle : copy.title}</h2>
      <div class="contact-topics">
        <button type="button" data-contact-trigger data-contact-subject="${explainedSubject}" data-contact-prompt="${buildContactPrompt(explainedPrompt, articleMetadata)}">${copy.explained}</button>
        <button type="button" data-contact-trigger data-contact-subject="${ideaSubject}" data-contact-prompt="${buildContactPrompt(ideaPrompt, articleMetadata)}">${copy.idea}</button>
        <button type="button" data-contact-trigger data-contact-subject="${articleMetadata ? subjectValue : helloSubject}" data-contact-prompt="${articleMetadata ? articleReplyPrompt : helloPrompt}">${articleMetadata ? copy.reply : copy.message}</button>
      </div>
      <form class="contact-form" data-contact-form>
        <input type="text" name="name" placeholder="${copy.namePlaceholder}" aria-label="${copy.namePlaceholder}" autocomplete="name" maxlength="${INSPIRE_MAX_NAME_LENGTH}" required>
        <input type="email" name="email" placeholder="${copy.emailPlaceholder}" aria-label="${copy.emailPlaceholder}" autocomplete="email" maxlength="${INSPIRE_MAX_EMAIL_LENGTH}" required>
        <input class="wide" type="text" name="subject" placeholder="${copy.subjectPlaceholder}" aria-label="${copy.subjectPlaceholder}" value="${subjectValue}" maxlength="${INSPIRE_MAX_SUBJECT_LENGTH}" ${articleMetadata ? "" : "required"}>
        <textarea class="wide" name="message" rows="5" placeholder="${copy.messagePlaceholder}" aria-label="${copy.messagePlaceholder}" maxlength="${INSPIRE_MAX_MESSAGE_LENGTH}" required></textarea>
        <p class="feedback" data-contact-feedback aria-live="polite"></p>
        <button class="button" type="submit">${copy.submitLabel}</button>
      </form>
    </section>
  `;
}

function initSharedHomeContactSections() {
  const targets = document.querySelectorAll("[data-shared-contact-home]");
  targets.forEach((target) => {
    if (target.dataset.sharedContactRendered === "true") return;
    target.innerHTML = buildSharedContactSectionHtml({ sectionId: "contact" });
    target.dataset.sharedContactRendered = "true";
  });
}

function getAnalyticsBaseParams() {
  return {
    page_path: window.location.pathname,
    page_lang: (document.documentElement.lang || "en").toLowerCase(),
  };
}

function getAnalyticsParams(extraParams = {}) {
  return {
    ...getAnalyticsBaseParams(),
    ...(getArticleMetadata() || {}),
    ...extraParams,
  };
}

function setLikeButtonState(button, liked) {
  if (!button) return;

  button.dataset.liked = liked ? "true" : "false";
  button.setAttribute("aria-pressed", liked ? "true" : "false");
}

function loadScriptOnce(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === "true") {
        resolve();
        return;
      }

      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error(`Failed to load ${src}`)), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.async = true;
    script.src = src;
    script.dataset.src = src;
    script.addEventListener("load", () => {
      script.dataset.loaded = "true";
      resolve();
    }, { once: true });
    script.addEventListener("error", () => reject(new Error(`Failed to load ${src}`)), { once: true });
    document.head.appendChild(script);
  });
}

async function initializeAnalytics() {
  const measurementId = getMeasurementId();
  if (!measurementId || INSPIRE_ANALYTICS.initialized) {
    return;
  }

  await loadScriptOnce(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`);

  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function gtag() {
    window.dataLayer.push(arguments);
  };

  // Session-scoped ID only — not persisted anywhere, resets on every page load.
  const sessionClientId = window.crypto && typeof window.crypto.randomUUID === "function"
    ? window.crypto.randomUUID()
    : `session-${Date.now()}-${Math.random().toString(16).slice(2)}`;

  window.gtag("js", new Date());
  window.gtag("config", measurementId, {
    storage: "none",         // No cookies written
    client_id: sessionClientId,
    anonymize_ip: true,
    send_page_view: false,
  });

  INSPIRE_ANALYTICS.scriptLoaded = true;
  INSPIRE_ANALYTICS.initialized = true;
  INSPIRE_ANALYTICS.measurementId = measurementId;

  trackAnalyticsEvent("page_view");
  if (isArticlePage()) {
    trackAnalyticsEvent("article_view");
  }
}

function trackAnalyticsEvent(eventName, params = {}) {
  if (!INSPIRE_ANALYTICS.initialized || typeof window.gtag !== "function") {
    return;
  }

  window.gtag("event", eventName, getAnalyticsParams(params));
}

function getVisitorToken() {
  if (INSPIRE_RUNTIME.visitorToken) {
    return INSPIRE_RUNTIME.visitorToken;
  }

  let token = "";
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    token = window.crypto.randomUUID();
  } else {
    token = `visitor-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  INSPIRE_RUNTIME.visitorToken = token;
  return token;
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Errors carry a message only when the server sent one meant for the reader. Otherwise it
// stays empty and the caller shows its own text, in the language of the page.
async function postJson(url, payload) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json",
    },
    body: JSON.stringify(payload),
  }).catch((error) => {
    throw new Error("", { cause: error });
  });

  let data = {};
  try {
    data = await response.json();
  } catch (error) {
    data = {};
  }

  if (!response.ok) {
    throw new Error(data && data.error ? data.error : "", { cause: `HTTP ${response.status}` });
  }

  return data;
}

async function trackArticleRead(eventType, extraMetadata = {}) {
  const articleMetadata = getArticleMetadata();
  const siteConfig = getSiteConfig();
  if (!articleMetadata || !siteConfig.readTrackEndpoint) {
    return null;
  }

  return postJson(siteConfig.readTrackEndpoint, {
    articleSlug: articleMetadata.article_slug,
    articlePath: articleMetadata.article_path,
    articleTitle: articleMetadata.article_title,
    articleLanguage: articleMetadata.article_language,
    articleType: articleMetadata.article_type,
    visitorToken: getVisitorToken(),
    eventType,
    source: "website-article",
    metadata: {
      page: window.location.pathname,
      ...extraMetadata,
    },
  });
}

async function initArticleCommunity() {
  const articleMetadata = getArticleMetadata();
  const siteConfig = getSiteConfig();
  const communityStrings = getPageStrings().community;
  const articleEndcap = document.querySelector(".article-endcap");

  if (
    !articleMetadata ||
    !articleEndcap ||
    !siteConfig.communitySummaryEndpoint ||
    !siteConfig.communityLikeEndpoint ||
    !siteConfig.contactEndpoint
  ) {
    return;
  }

  const visitorToken = getVisitorToken();
  const actionSection = document.createElement("section");
  actionSection.className = "article-community";
  actionSection.innerHTML = `
    <div class="article-community__actions">
      <button type="button" class="article-community__like" data-like-button data-liked="false" aria-label="${communityStrings.like}" aria-pressed="false">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5 4.2 12.7a5 5 0 0 1 7.1-7.1l.7.7.7-.7a5 5 0 0 1 7.1 7.1Z"/></svg>
        <span class="article-community__like-count" data-like-count>0</span>
      </button>
      <button
        type="button"
        class="article-community__comment-button"
        data-scroll-contact
        aria-label="${communityStrings.commentButton}"
        title="${communityStrings.commentButton}"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H11l-4.5 4v-4H4Z"/></svg>
      </button>
    </div>
  `;

  const contactSectionHost = document.createElement("div");
  contactSectionHost.innerHTML = buildSharedContactSectionHtml({
    sectionId: "article-contact",
    extraClass: "article-contact-section",
    articleMetadata,
  });
  const contactSection = contactSectionHost.firstElementChild;

  articleEndcap.parentNode.insertBefore(actionSection, articleEndcap);
  articleEndcap.insertAdjacentElement("afterend", contactSection);

  const likeButton = actionSection.querySelector("[data-like-button]");
  const likeCount = actionSection.querySelector("[data-like-count]");
  const commentButton = actionSection.querySelector("[data-scroll-contact]");

  async function refreshCommunity() {
    try {
      const summary = await postJson(siteConfig.communitySummaryEndpoint, {
        articleSlug: articleMetadata.article_slug,
        visitorToken,
      });

      likeCount.textContent = String(summary.likeCount || 0);
      setLikeButtonState(likeButton, Boolean(summary.likedByCurrentVisitor));
      likeButton.setAttribute("aria-label", summary.likedByCurrentVisitor ? communityStrings.liked : communityStrings.like);
    } catch (error) {
      console.error("Unable to refresh article community", error);
    }
  }

  likeButton.addEventListener("click", async () => {
    const wasLiked = likeButton.dataset.liked === "true";
    const optimisticLiked = !wasLiked;

    likeButton.disabled = true;
    setLikeButtonState(likeButton, optimisticLiked);
    likeButton.setAttribute("aria-label", optimisticLiked ? communityStrings.liked : communityStrings.like);

    try {
      const response = await postJson(siteConfig.communityLikeEndpoint, {
        articleSlug: articleMetadata.article_slug,
        articleTitle: articleMetadata.article_title,
        articleLanguage: articleMetadata.article_language,
        articleType: articleMetadata.article_type,
        visitorToken,
        source: "website-article",
        metadata: {
          page: window.location.pathname,
        },
      });

      likeCount.textContent = String(response.likeCount || 0);
      setLikeButtonState(likeButton, Boolean(response.likedByCurrentVisitor));
      likeButton.setAttribute("aria-label", response.likedByCurrentVisitor ? communityStrings.liked : communityStrings.like);
      trackAnalyticsEvent("article_like", {
        liked: response.likedByCurrentVisitor ? "true" : "false",
      });
    } catch (error) {
      setLikeButtonState(likeButton, wasLiked);
      likeButton.setAttribute("aria-label", wasLiked ? communityStrings.liked : communityStrings.like);
      console.error("Unable to update like", error);
      const form = contactSection.querySelector("[data-contact-form]");
      if (form) {
        setContactFeedback(form, error && error.message ? error.message : communityStrings.likeError, true);
      }
    } finally {
      likeButton.disabled = false;
    }
  });

  if (commentButton && contactSection) {
    commentButton.addEventListener("click", () => {
      contactSection.scrollIntoView({ behavior: "auto", block: "start" });
      const messageField = contactSection.querySelector('textarea[name="message"]');
      if (messageField) {
        window.setTimeout(() => messageField.focus(), 250);
      }
    });
  }

  initContactForm();
  await refreshCommunity();
}

function initArticleAnalytics() {
  const articleMetadata = getArticleMetadata();
  if (!articleMetadata) {
    return;
  }

  const trackedThresholds = new Set();
  let readCompleteTracked = false;
  let openedTracked = false;
  let engagedTracked = false;
  let activeSeconds = 0;

  async function maybeTrackOpened() {
    if (openedTracked) {
      return;
    }

    openedTracked = true;
    try {
      await trackArticleRead("opened");
    } catch (error) {
      console.error("Unable to track article open", error);
    }
  }

  async function maybeTrackEngagedRead() {
    if (engagedTracked || activeSeconds < 10) {
      return;
    }

    engagedTracked = true;

    try {
      await trackArticleRead("engaged", {
        active_seconds: activeSeconds,
      });
    } catch (error) {
      engagedTracked = false;
      console.error("Unable to track engaged article read", error);
    }
  }

  window.setInterval(() => {
    if (!document.hidden) {
      activeSeconds += 1;
      maybeTrackEngagedRead();
      maybeTrackReadComplete();
    }
  }, 1000);

  function getScrollProgress() {
    const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
    if (scrollHeight <= 0) {
      return 100;
    }

    return Math.min(100, Math.max(0, (window.scrollY / scrollHeight) * 100));
  }

  function maybeTrackReadComplete() {
    if (readCompleteTracked) {
      return;
    }

    const scrollProgress = getScrollProgress();
    if (
      scrollProgress >= INSPIRE_READ_COMPLETE_SCROLL_THRESHOLD &&
      activeSeconds >= INSPIRE_READ_COMPLETE_MIN_ACTIVE_SECONDS
    ) {
      readCompleteTracked = true;
      trackAnalyticsEvent("article_read_complete", {
        active_seconds: activeSeconds,
        scroll_percent: INSPIRE_READ_COMPLETE_SCROLL_THRESHOLD,
      });
    }
  }

  const handleScroll = () => {
    const scrollProgress = getScrollProgress();

    INSPIRE_TRACKED_SCROLL_THRESHOLDS.forEach((threshold) => {
      if (scrollProgress >= threshold && !trackedThresholds.has(threshold)) {
        trackedThresholds.add(threshold);
        trackAnalyticsEvent("scroll_depth", {
          percent_scrolled: threshold,
        });
      }
    });

    maybeTrackReadComplete();
  };

  window.addEventListener("scroll", handleScroll, { passive: true });
  document.addEventListener("visibilitychange", maybeTrackReadComplete);
  maybeTrackOpened();
  handleScroll();
}

function initOutboundLinkTracking() {
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a[href]");
    if (!link) return;

    const href = link.getAttribute("href") || "";
    if (!href || href.startsWith("#")) {
      return;
    }

    try {
      const url = new URL(link.href, window.location.href);
      if (url.hostname !== window.location.hostname) {
        trackAnalyticsEvent("outbound_click", {
          outbound_url: url.href,
        });
      }
    } catch (error) {
      // Ignore malformed URLs
    }
  });
}

function initScrollProgress() {
  const progressBar = document.getElementById("progressBar");

  if (!progressBar) return;

  window.addEventListener("scroll", () => {
    const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
    const scrolled = window.scrollY;
    const progress = scrollHeight > 0 ? (scrolled / scrollHeight) * 100 : 0;

    progressBar.style.transform = `scaleX(${progress / 100})`;
  }, { passive: true });
}

// Every scrollIntoView here uses behavior "auto", so that style.css decides: smooth, or at once
// for readers who prefer reduced motion.
function initSmoothScroll() {
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener("click", function onAnchorClick(e) {
      const href = this.getAttribute("href");

      if (href === "#") return;

      const target = document.querySelector(href);

      if (target) {
        e.preventDefault();
        target.scrollIntoView({
          behavior: "auto",
          block: "start",
        });
        history.pushState(null, null, href);
      }
    });
  });
}

function initNavbarScroll() {
  const nav = document.querySelector("nav");

  if (!nav) return;

  window.addEventListener("scroll", () => {
    const currentScroll = window.pageYOffset;

    if (currentScroll > 100) {
      nav.classList.add("scrolled");
    } else {
      nav.classList.remove("scrolled");
    }
  }, { passive: true });
}


// Buttons that navigate (e.g. the nav "Subscribe" CTA) carry their target in
// data-href instead of an inline onclick, so the CSP can forbid inline script.
function initNavButtons() {
  document.querySelectorAll("button[data-href]").forEach((button) => {
    if (button.dataset.hrefBound === "true") return;
    button.dataset.hrefBound = "true";
    button.addEventListener("click", () => {
      window.location.href = button.dataset.href;
    });
  });
}

function initExternalLinks() {
  const links = document.querySelectorAll('a[href^="http"]');

  links.forEach((link) => {
    if (!link.getAttribute("target")) {
      const linkHost = new URL(link.href).hostname;
      const currentHost = window.location.hostname;

      if (linkHost !== currentHost) {
        link.setAttribute("target", "_blank");
        link.setAttribute("rel", "noopener noreferrer");
      }
    }
  });
}


function initKeyboardNav() {
  if (!document.querySelector(".skip-link")) {
    const skipLink = document.createElement("a");
    skipLink.href = "#main";
    skipLink.className = "skip-link";
    skipLink.textContent = getPageStrings().meta.skipToContent;
    document.body.insertBefore(skipLink, document.body.firstChild);
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Tab") {
      document.body.classList.add("keyboard-nav");
    }
  });

  document.addEventListener("mousedown", () => {
    document.body.classList.remove("keyboard-nav");
  });
}

// The eye in the logo looks at the mouse or finger.
function initLogoEye() {
  const pupil = document.querySelector(".logo-pupil");
  if (!pupil || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }

  window.addEventListener("pointermove", (e) => {
    const box = pupil.ownerSVGElement.getBoundingClientRect();
    const x = e.clientX - box.left - box.width / 2;
    const y = e.clientY - box.top - box.height * 0.29;
    const reach = 3.4 / Math.max(40, Math.hypot(x, y));
    pupil.setAttribute("transform", `translate(${(x * reach).toFixed(2)} ${(y * reach).toFixed(2)})`);
  }, { passive: true });
}

function setSubscribeFeedback(form, message, isError = false) {
  const feedback = form.querySelector("[data-subscribe-feedback]");

  if (!feedback) return;

  feedback.textContent = message || "";
  feedback.classList.toggle("is-error", isError);
}

function initSubscribeForms() {
  const forms = document.querySelectorAll("[data-subscribe-form]");

  if (forms.length === 0) return;

  const config = getSiteConfig();
  const strings = getPageStrings().subscribe;
  const endpoint = typeof config.subscribeEndpoint === "string"
    ? config.subscribeEndpoint.trim()
    : "";

  forms.forEach((form) => {
    if (form.dataset.subscribeBound === "true") return;
    form.dataset.subscribeBound = "true";

    form.addEventListener("submit", async (e) => {
      e.preventDefault();

      const emailInput = form.querySelector('input[type="email"]');
      const submitButton = form.querySelector('button[type="submit"]');
      const email = emailInput ? emailInput.value.trim() : "";
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (!email) {
        setSubscribeFeedback(form, strings.missingEmail, true);
        if (emailInput) emailInput.focus();
        return;
      }

      if (!emailPattern.test(email) || email.length > INSPIRE_MAX_EMAIL_LENGTH) {
        setSubscribeFeedback(form, email.length > INSPIRE_MAX_EMAIL_LENGTH ? strings.emailTooLong : strings.invalidEmail, true);
        if (emailInput) emailInput.focus();
        return;
      }

      if (!endpoint) {
        setSubscribeFeedback(form, strings.endpointMissing, true);
        return;
      }

      if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = "...";
      }

      setSubscribeFeedback(form, strings.submitting);

      try {
        const payload = await postJson(endpoint, {
          email,
          source: config.subscribeSource || "website",
          language: config.subscribeLanguage || document.documentElement.lang || "en",
          metadata: {
            page: window.location.pathname,
          },
        });

        form.reset();
        setSubscribeFeedback(form, payload.message || strings.success);
        trackAnalyticsEvent("subscribe_success");
      } catch (error) {
        setSubscribeFeedback(form, error && error.message ? error.message : strings.failed, true);
      } finally {
        if (submitButton) {
          submitButton.disabled = false;
          submitButton.textContent = strings.submitLabel;
        }
      }
    });
  });
}

function setContactFeedback(form, message, isError = false) {
  const feedback = form.querySelector("[data-contact-feedback]");

  if (!feedback) return;

  feedback.textContent = message || "";
  feedback.classList.toggle("is-error", isError);
}

function initContactForm() {
  const config = getSiteConfig();
  const strings = getPageStrings().contact;
  const endpoint = typeof config.contactEndpoint === "string"
    ? config.contactEndpoint.trim()
    : "";
  const form = document.querySelector("[data-contact-form]");

  if (!form || form.dataset.contactBound === "true") return;
  form.dataset.contactBound = "true";

  const triggers = document.querySelectorAll("[data-contact-trigger]");
  const subjectInput = form.querySelector('input[name="subject"]');
  const messageInput = form.querySelector('textarea[name="message"]');
  const nameInput = form.querySelector('input[name="name"]');

  triggers.forEach((trigger) => {
    trigger.addEventListener("click", (e) => {
      e.preventDefault();

      if (subjectInput && trigger.dataset.contactSubject) {
        subjectInput.value = trigger.dataset.contactSubject;
      }

      if (messageInput && trigger.dataset.contactPrompt) {
        messageInput.value = trigger.dataset.contactPrompt.replace(/%0A/g, "\n");
      }

      form.scrollIntoView({ behavior: "auto", block: "center" });
      if (nameInput) nameInput.focus();
    });
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const currentNameInput = form.querySelector('input[name="name"]');
    const emailInput = form.querySelector('input[name="email"]');
    const currentSubjectInput = form.querySelector('input[name="subject"]');
    const currentMessageInput = form.querySelector('textarea[name="message"]');
    const submitButton = form.querySelector('button[type="submit"]');
    const name = currentNameInput ? currentNameInput.value.trim() : "";
    const email = emailInput ? emailInput.value.trim() : "";
    const subject = currentSubjectInput ? currentSubjectInput.value.trim() : "";
    const message = currentMessageInput ? currentMessageInput.value.trim() : "";
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (name.length < 2) {
      setContactFeedback(form, strings.missingName, true);
      if (currentNameInput) currentNameInput.focus();
      return;
    }

    if (name.length > INSPIRE_MAX_NAME_LENGTH) {
      setContactFeedback(form, strings.nameTooLong, true);
      if (currentNameInput) currentNameInput.focus();
      return;
    }

    if (!emailPattern.test(email) || email.length > INSPIRE_MAX_EMAIL_LENGTH) {
      setContactFeedback(form, email.length > INSPIRE_MAX_EMAIL_LENGTH ? strings.emailTooLong : strings.invalidEmail, true);
      if (emailInput) emailInput.focus();
      return;
    }

    if (message.length < 10) {
      setContactFeedback(form, strings.shortMessage, true);
      if (currentMessageInput) currentMessageInput.focus();
      return;
    }

    if (message.length > INSPIRE_MAX_MESSAGE_LENGTH) {
      setContactFeedback(form, strings.messageTooLong, true);
      if (currentMessageInput) currentMessageInput.focus();
      return;
    }

    if (!endpoint) {
      setContactFeedback(form, strings.endpointMissing, true);
      return;
    }

    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "...";
    }

    setContactFeedback(form, strings.submitting);

    try {
      const payload = await postJson(endpoint, {
        name,
        email,
        subject: subject || "Website message",
        message,
        source: config.contactSource || "website-contact",
        metadata: {
          page: window.location.pathname,
        },
      });

      form.reset();
      setContactFeedback(form, payload.message || strings.success);
      trackAnalyticsEvent("contact_success");
    } catch (error) {
      setContactFeedback(form, error && error.message ? error.message : strings.failed, true);
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = strings.submitLabel;
      }
    }
  });
}

function initLastUpdated() {
  const targets = document.querySelectorAll("[data-last-updated]");
  const metaStrings = getPageStrings().meta;

  if (targets.length === 0) return;

  const rawLastModified = document.lastModified;
  const parsed = rawLastModified ? new Date(rawLastModified) : new Date();
  const lastUpdated = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const formatted = lastUpdated.toLocaleString(metaStrings.locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  targets.forEach((target) => {
    target.textContent = `${metaStrings.lastUpdatedPrefix} ${formatted}`;
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initializeAnalytics().catch((error) => {
    console.error("Analytics initialization failed", error);
  });
  initLogoEye();
  initSharedHomeContactSections();
  initScrollProgress();
  initSmoothScroll();
  initNavbarScroll();
  initNavButtons();
  initSubscribeForms();
  initContactForm();
  initExternalLinks();
  initKeyboardNav();
  initLastUpdated();
  initOutboundLinkTracking();
  initArticleAnalytics();
  initArticleCommunity().catch((error) => {
    console.error("Article community failed to initialize", error);
  });

});

window.addEventListener("error", (e) => {
  console.error("Error:", e.message, "at", e.filename, "line", e.lineno);
});

document.addEventListener("components:loaded", () => {
  initSharedHomeContactSections();
  initScrollProgress();
  initSmoothScroll();
  initNavbarScroll();
  initNavButtons();
  initSubscribeForms();
  initContactForm();
  initExternalLinks();
  initLastUpdated();
  initOutboundLinkTracking();
});

window.siteUtils = {
  trackAnalyticsEvent,
  getArticleMetadata,
};
