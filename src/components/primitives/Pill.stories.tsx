// @ts-nocheck
import type { Meta, StoryObj } from '@storybook/react';
import { Pill } from './Pill';

const meta: Meta<typeof Pill> = {
  title: 'Primitives/Pill',
  component: Pill,
};
export default meta;

export const Primary: StoryObj<typeof Pill> = { args: { variant: 'primary', children: 'Primary' } };
export const Success: StoryObj<typeof Pill> = { args: { variant: 'success', children: 'Success' } };
export const Warning: StoryObj<typeof Pill> = { args: { variant: 'warning', children: 'Warning' } };
export const Danger:  StoryObj<typeof Pill> = { args: { variant: 'danger',  children: 'Danger'  } };
export const Info:    StoryObj<typeof Pill> = { args: { variant: 'info',    children: 'Info'    } };
export const Neutral: StoryObj<typeof Pill> = { args: { variant: 'neutral', children: 'Neutral' } };
export const Small:   StoryObj<typeof Pill> = { args: { variant: 'primary', size: 'sm', children: 'sm' } };
