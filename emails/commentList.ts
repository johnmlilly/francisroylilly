import { SITE_URL } from '../src/consts.js';
import { button, escapeHtml } from './layout.js';

export interface EmailComment {
  postSlug: string;
  name: string;
  message: string;
}

/** Comments grouped under their post's title, in the order given. */
export function renderCommentsByPost(
  comments: readonly EmailComment[],
  postTitles: ReadonlyMap<string, string>
): string {
  // The comment form accepts any postSlug, so only slugs of published posts
  // are linked; everything else shares one unlinked group.
  const groups = new Map<string | null, EmailComment[]>();
  for (const comment of comments) {
    const slug = postTitles.has(comment.postSlug) ? comment.postSlug : null;
    const group = groups.get(slug);
    if (group) group.push(comment);
    else groups.set(slug, [comment]);
  }

  return [...groups]
    .map(([slug, group]) => {
      const title = (slug !== null && postTitles.get(slug)) || 'Unknown post';
      return `
    <h2 style="margin:24px 0 4px;color:#4C6085;font-size:20px;">${escapeHtml(title)}</h2>
    ${group.map(renderComment).join('')}
    ${slug === null ? '' : button(`${SITE_URL}/blog/${slug}/`, 'View the post')}`;
    })
    .join('');
}

function renderComment({ name, message }: EmailComment): string {
  return `
    <p style="margin:12px 0 0;font-weight:700;">${escapeHtml(name)}</p>
    <p style="margin:0;">${escapeHtml(message).replace(/\r\n|\r|\n/g, '<br />')}</p>`;
}
