import type { UINode } from '@/components/declarative/types';

/**
 * Deep-merge two Declarative UI trees for infinite scroll support.
 *
 * When a panel returns paginated data (cursor-based), new items must be
 * **appended** to the existing List rather than replacing the whole tree.
 * This function walks the tree and merges List.items arrays.
 */
export function mergeListItems(existing: UINode, incoming: UINode): UINode {
  // Direct List merge, append items
  if (incoming.type === 'List' && existing.type === 'List') {
    const existingItems = (existing.props?.items as unknown[]) || [];
    const incomingItems = (incoming.props?.items as unknown[]) || [];
    return {
      ...incoming,
      props: {
        ...incoming.props,
        items: [...existingItems, ...incomingItems],
      },
    };
  }

  // Container with children array (Stack, Grid, Section, Page)
  const inChildren = incoming.props?.children as UINode[] | undefined;
  const exChildren = existing.props?.children as UINode[] | undefined;
  if (inChildren && exChildren) {
    return {
      ...incoming,
      props: {
        ...incoming.props,
        children: inChildren.map((child, i) => {
          const existingChild = exChildren[i];
          if (existingChild) return mergeListItems(existingChild, child);
          return child;
        }),
      },
    };
  }

  // Tabs, merge each tab's children individually
  const inTabs = incoming.props?.tabs as Array<{ children?: UINode[] }> | undefined;
  const exTabs = existing.props?.tabs as Array<{ children?: UINode[] }> | undefined;
  if (inTabs && exTabs) {
    return {
      ...incoming,
      props: {
        ...incoming.props,
        tabs: inTabs.map((tab, i) => {
          const existingTab = exTabs[i];
          if (existingTab?.children && tab.children) {
            return {
              ...tab,
              children: tab.children.map((child, j) => {
                const ec = existingTab.children?.[j];
                return ec ? mergeListItems(ec as UINode, child as UINode) : child;
              }),
            };
          }
          return tab;
        }),
      },
    };
  }

  // No mergeable structure found, replace entirely
  return incoming;
}
