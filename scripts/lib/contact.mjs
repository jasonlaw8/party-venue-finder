export const SUPPORT_EMAIL = "hello@partyvenuefinder.com";
export const SUPPORT_MAILTO = `mailto:${SUPPORT_EMAIL}`;

export function supportMailtoLink(label = SUPPORT_EMAIL) {
  return `<a href="${SUPPORT_MAILTO}">${label}</a>`;
}
