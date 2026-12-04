// @ts-nocheck
import type { Meta, StoryObj } from '@storybook/react';
import { Divider } from './Divider';

const meta: Meta<typeof Divider> = { title: 'Primitives/Divider', component: Divider };
export default meta;

export const Subtle:   StoryObj<typeof Divider> = { args: { strength: 'subtle' } };
export const Default:  StoryObj<typeof Divider> = { args: { strength: 'default' } };
export const Strong:   StoryObj<typeof Divider> = { args: { strength: 'strong' } };
export const Vertical: StoryObj<typeof Divider> = { args: { strength: 'default', orientation: 'vertical' } };
