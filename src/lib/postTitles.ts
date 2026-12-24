import { getCollection } from 'astro:content';

/** Titles of published posts, keyed by the slug comments are stored under. */
export async function getPostTitles(): Promise<Map<string, string>> {
  const posts = await getCollection('blog', ({ data }) => data.isPublished);
  return new Map(posts.map((post) => [post.id, post.data.title]));
}
