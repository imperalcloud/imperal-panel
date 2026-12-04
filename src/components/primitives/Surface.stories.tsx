// @ts-nocheck
import type { Meta, StoryObj } from '@storybook/react';
import { Surface } from './Surface';

const meta: Meta<typeof Surface> = {
  title: 'Primitives/Surface',
  component: Surface,
};
export default meta;

export const Tier0: StoryObj<typeof Surface> = { args: { tier: 0, children: 'Tier 0, app shell' } };
export const Tier1: StoryObj<typeof Surface> = { args: { tier: 1, children: 'Tier 1, panel' } };
export const Tier2: StoryObj<typeof Surface> = { args: { tier: 2, children: 'Tier 2, card' } };
export const Tier3: StoryObj<typeof Surface> = { args: { tier: 3, children: 'Tier 3, raised' } };
export const BorderedPanel: StoryObj<typeof Surface> = { args: { tier: 1, bordered: true, children: 'Bordered panel' } };
export const RaisedCard: StoryObj<typeof Surface> = { args: { tier: 2, raised: true, children: 'Raised card' } };
