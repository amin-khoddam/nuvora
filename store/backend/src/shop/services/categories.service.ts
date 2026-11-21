import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { CategoryDto, CategoryListResponseDto, CategorySuggestionDto } from '../dto/response.dto.js';
import { localize } from '../locale.js';
import { toFilterDto } from '../mappers/filter.mapper.js';
import { CATEGORY_MAX_DEPTH, type CurrencyCode, type Locale } from '../shop.constants.js';
import { CurrencyService } from './currency.service.js';
import { TtlLoader } from './ttl-loader.js';

const INDEX_TTL_MS = 60_000;

const CATEGORY_ORDER = [{ sortOrder: 'asc' }, { nameEn: 'asc' }] satisfies Prisma.CategoryOrderByWithRelationInput[];

const CATEGORY_INCLUDE = {
  filters: {
    orderBy: { sortOrder: 'asc' },
    include: {
      filter: {
        include: {
          options: { orderBy: { sortOrder: 'asc' } },
          presets: { orderBy: { sortOrder: 'asc' } },
        },
      },
    },
  },
} satisfies Prisma.CategoryInclude;

type CategoryRow = Prisma.CategoryGetPayload<{ include: typeof CATEGORY_INCLUDE }>;

/** The few fields needed to resolve URLs and search; no filters, so it stays cheap to cache. */
export interface CategoryNode {
  id: string;
  slug: string;
  parentId: string | null;
  nameEn: string;
  nameFa: string;
}

interface CategoryIndex {
  byId: Map<string, CategoryNode>;
  childrenOf: Map<string | null, CategoryNode[]>;
}

function groupBy<T, K>(items: readonly T[], keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}

@Injectable()
export class CategoriesService {
  private readonly index = new TtlLoader(INDEX_TTL_MS, () => this.loadIndex());

  constructor(
    private readonly prisma: PrismaService,
    private readonly currencies: CurrencyService,
  ) {}

  /** The whole tree with filters, in one query. Money filter bounds follow `currency`. */
  async getTree(locale: Locale, currency: CurrencyCode): Promise<CategoryListResponseDto> {
    const [rate, rows] = await Promise.all([
      this.currencies.getRate(currency),
      this.prisma.category.findMany({ include: CATEGORY_INCLUDE, orderBy: CATEGORY_ORDER }),
    ]);
    const childrenOf = groupBy<CategoryRow, string | null>(rows, (row) => row.parentId);

    const build = (parentId: string | null): CategoryDto[] =>
      (childrenOf.get(parentId) ?? []).map((row) => ({
        id: row.id,
        slug: row.slug,
        name: localize(locale, row.nameEn, row.nameFa),
        image: row.imageUrl,
        filters: row.filters.flatMap((link) => {
          const filter = toFilterDto(link.filter, locale, rate);
          return filter ? [filter] : [];
        }),
        children: build(row.id),
      }));

    const data = build(null);
    return { data, meta: { total: data.length } };
  }

  /** Resolves `['audio', 'headphones']` to the category chain, or null when a segment does not exist. */
  async resolveSlugPath(slugs: readonly string[]): Promise<CategoryNode[] | null> {
    const { childrenOf } = await this.index.get();
    const path: CategoryNode[] = [];
    let parentId: string | null = null;

    for (const slug of slugs) {
      const node: CategoryNode | undefined = (childrenOf.get(parentId) ?? []).find((child) => child.slug === slug);
      if (!node) return null;
      path.push(node);
      parentId = node.id;
    }
    return path;
  }

  /** The category's own id plus every descendant's. */
  async collectDescendantIds(rootId: string): Promise<string[]> {
    const { childrenOf } = await this.index.get();
    const visited = new Set<string>();
    const stack = [rootId];

    while (stack.length > 0) {
      const id = stack.pop();
      if (id === undefined || visited.has(id)) continue;
      visited.add(id);
      for (const child of childrenOf.get(id) ?? []) stack.push(child.id);
    }
    return [...visited];
  }

  async suggest(term: string, locale: Locale, limit: number): Promise<CategorySuggestionDto[]> {
    const index = await this.index.get();
    const needle = term.toLowerCase();
    const matches: CategorySuggestionDto[] = [];

    for (const node of index.byId.values()) {
      if (matches.length >= limit) break;
      if (!node.nameEn.toLowerCase().includes(needle) && !node.nameFa.includes(term)) continue;

      const chain = this.chainOf(node, index);
      matches.push({
        id: node.id,
        name: localize(locale, node.nameEn, node.nameFa),
        path: chain.map((item) => item.slug),
        trail: chain.slice(0, -1).map((item) => localize(locale, item.nameEn, item.nameFa)),
      });
    }
    return matches;
  }

  /** Root → node. Bounded, so corrupt data (a parent cycle) can never loop forever. */
  private chainOf(node: CategoryNode, index: CategoryIndex): CategoryNode[] {
    const chain = [node];
    let current = node;

    while (current.parentId !== null && chain.length <= CATEGORY_MAX_DEPTH + 2) {
      const parent = index.byId.get(current.parentId);
      if (!parent) break;
      chain.unshift(parent);
      current = parent;
    }
    return chain;
  }

  private async loadIndex(): Promise<CategoryIndex> {
    const nodes = await this.prisma.category.findMany({
      select: { id: true, slug: true, parentId: true, nameEn: true, nameFa: true },
      orderBy: CATEGORY_ORDER,
    });

    return {
      byId: new Map(nodes.map((node) => [node.id, node])),
      childrenOf: groupBy(nodes, (node) => node.parentId),
    };
  }
}