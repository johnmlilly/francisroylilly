import { Comment, sql } from '../../db/client.js';

/**
 * `Comment.postSlug` cut to 200 characters. The comment form doesn't limit it,
 * and loading a few huge values could use up a run's CPU allowance. Real slugs
 * are far shorter; a cut one just shows as an unknown post.
 */
export const boundedPostSlug = sql<string>`substr(${Comment.postSlug}, 1, 200)`;
