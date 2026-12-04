// @ts-nocheck
import type { Meta, StoryObj } from '@storybook/react';
import { Stack } from './Stack';

const meta: Meta<typeof Stack> = { title: 'Primitives/Stack', component: Stack };
export default meta;

export const Vertical: StoryObj<typeof Stack> = { args: { gap: 3, children: <><div>A</div><div>B</div><div>C</div></> } };
export const Horizontal: StoryObj<typeof Stack> = { args: { gap: 3, direction: 'row', children: <><div>A</div><div>B</div><div>C</div></> } };
export const PanelNest:  StoryObj<typeof Stack> = { args: { gap: 3, surface: 1, children: <><div>A</div><div>B</div></> } };
