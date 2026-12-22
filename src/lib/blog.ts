import { loader } from 'fumadocs-core/source';
import { defineCollections } from 'fumadocs-mdx/macro';
import { blogFrontmatterSchema, parseBlogFrontmatter } from './blog-frontmatter';

const blogCollection = defineCollections({
  type: 'doc',
  dir: 'content/blog',
  async: false,
  schema: blogFrontmatterSchema,
  postprocess: {
    includeProcessedMarkdown: true,
  },
});

export const blogSource = loader({
  baseUrl: '/posts',
  source: blogCollection.toFumadocsSource(),
});

export type BlogPost = (typeof blogSource)['$inferPage'];
export type TaxonomyEntry = Readonly<{
  name: string;
  posts: readonly BlogPost[];
}>;

const featuredCategoryNames = ['工作', '備忘録'] as const;
const allPages = blogSource.getPages();

for (const page of allPages) {
  parseBlogFrontmatter(page.data, page.path);
}

const isPost = (page: BlogPost): boolean => {
  return page.slugs.length > 0;
};

const byPublishedDateDescending = (left: BlogPost, right: BlogPost): number => {
  return right.data.publishedAt.localeCompare(left.data.publishedAt);
};

const byTaxonomyName = (left: TaxonomyEntry, right: TaxonomyEntry): number => {
  return left.name.localeCompare(right.name);
};

export const getHomePage = (): BlogPost | undefined => {
  return blogSource.getPage([]);
};

export const getPublishedPosts = (): readonly BlogPost[] => {
  return allPages.filter((page) => isPost(page) && !page.data.draft).toSorted(byPublishedDateDescending);
};

export const getSinglePostSlug = (post: BlogPost): string => {
  const slug = post.slugs[0];
  if (slug === undefined || post.slugs.length !== 1) {
    throw new Error(`Blog posts must use exactly one URL segment: ${post.slugs.join('/')}`);
  }
  return slug;
};

export const getDraftPosts = (): readonly BlogPost[] => {
  return allPages.filter((page) => isPost(page) && page.data.draft).toSorted(byPublishedDateDescending);
};

export const getPublishedPost = (slugs: string[]): BlogPost | undefined => {
  const page = blogSource.getPage(slugs);
  if (page === undefined || !isPost(page) || page.data.draft) return undefined;
  return page;
};

export const getVisiblePost = (slugs: string[]): BlogPost | undefined => {
  const publishedPost = getPublishedPost(slugs);
  if (publishedPost !== undefined) return publishedPost;
  if (process.env.NODE_ENV === 'production') return undefined;

  const draft = blogSource.getPage(slugs);
  return draft !== undefined && isPost(draft) && draft.data.draft ? draft : undefined;
};

const createTaxonomy = (field: 'categories' | 'tags'): readonly TaxonomyEntry[] => {
  const grouped = new Map<string, BlogPost[]>();

  for (const post of getPublishedPosts()) {
    for (const name of post.data[field]) {
      const existing = grouped.get(name);
      if (existing === undefined) grouped.set(name, [post]);
      else existing.push(post);
    }
  }

  return Array.from(grouped, ([name, posts]) => ({
    name,
    posts: posts.toSorted(byPublishedDateDescending),
  })).toSorted(byTaxonomyName);
};

export const tagsWithPosts = createTaxonomy('tags');
export const categoriesWithPosts = createTaxonomy('categories');
export const tagNames = tagsWithPosts.map(({ name }) => name);
export const categoryNames = categoriesWithPosts.map(({ name }) => name);

export const featuredCategories = featuredCategoryNames
  .map((name) => categoriesWithPosts.find((entry) => entry.name === name))
  .filter((entry): entry is TaxonomyEntry => entry !== undefined);

export const otherCategories = categoriesWithPosts.filter(
  ({ name }) => !featuredCategoryNames.some((featuredName) => featuredName === name),
);

export const categoriesByPostCount = (): readonly TaxonomyEntry[] => {
  return [
    ...featuredCategories,
    ...otherCategories.toSorted(
      (left, right) => right.posts.length - left.posts.length || byTaxonomyName(left, right),
    ),
  ];
};

export const categoriesForIndex = (): readonly TaxonomyEntry[] => {
  return [
    ...featuredCategories.toSorted(byTaxonomyName),
    ...otherCategories.toSorted(
      (left, right) => right.posts.length - left.posts.length || byTaxonomyName(left, right),
    ),
  ];
};

export const tagsByPostCount = (): readonly TaxonomyEntry[] => {
  return tagsWithPosts.toSorted(
    (left, right) => right.posts.length - left.posts.length || byTaxonomyName(left, right),
  );
};

export const findCategory = (name: string): TaxonomyEntry | undefined => {
  return categoriesWithPosts.find((entry) => entry.name === name);
};

export const findTag = (name: string): TaxonomyEntry | undefined => {
  return tagsWithPosts.find((entry) => entry.name === name);
};

export const postLastModifiedAt = (post: BlogPost): string => {
  return post.data.updatedAt ?? post.data.publishedAt;
};

export const latestPostModifiedAt = (posts: readonly BlogPost[]): string => {
  const latest = posts.map(postLastModifiedAt).toSorted().at(-1);
  if (latest === undefined) {
    throw new Error('latestPostModifiedAt requires at least one published post');
  }
  return latest;
};

export const formatJapaneseDate = (isoDate: string): string => {
  return new Date(`${isoDate}T00:00:00+09:00`).toLocaleDateString('ja-JP', {
    timeZone: 'Asia/Tokyo',
  });
};

export const toRfc822Date = (isoDate: string): string => {
  return new Date(`${isoDate}T00:00:00+09:00`).toUTCString();
};

export const termPath = (basePath: '/categories' | '/tags', name: string): string => {
  return `${basePath}/${encodeURIComponent(name)}`;
};

export const decodeTermSegment = (segment: string): string | undefined => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return undefined;
  }
};
