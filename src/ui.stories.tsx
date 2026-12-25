import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, Rows, Picker } from "./ui";
import { load, colors, ink } from "./store";
import "./style.css";
const meta = {
  title: "Atlas/Controls",
  component: Button,
  decorators: [
    (Story, ctx) => {
      const light = ctx.parameters.light;
      document.documentElement.dataset.theme = light ? "light" : "dark";
      (light ? ink : colors).forEach((c, i) =>
        document.documentElement.style.setProperty("--c" + i, c),
      );
      return (
        <div style={{ background: "var(--bg)", padding: 24 }}>
          <Story />
        </div>
      );
    },
  ],
  loaders: [
    async () => {
      load(await fetch("./atlas.json").then((r) => r.json()));
      return {};
    },
  ],
} satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Primary: Story = {
  args: { variant: "default", children: "Start race" },
};
export const Disabled: Story = {
  args: { disabled: true, children: "Loading…" },
};
export const Light: Story = {
  parameters: { light: true },
  render: () => <Rows ids={[0, 25, 300]} />,
};
export const Empty: Story = { render: () => <Rows ids={[]} /> };
export const MobilePicker: Story = {
  render: () => (
    <div style={{ width: "min(100%,320px)" }}>
      <Picker label="Starting entry" i={1} choose={() => {}} />
    </div>
  ),
};

import Landing from "./Landing";
export const Cover: Story = {
  parameters: { layout: "fullscreen", light: true },
  render: () => <Landing navigate={() => {}} search={() => {}} />,
};
import Bookshelf from "./react-bits/Shelf";
import Network from "./Network";
import "./desk.css";
export const ReadingShelf: Story = {
  parameters: { light: true },
  render: () => <Bookshelf ids={[0, 43, 800, 612, 21, 56, 250]} />,
};
export const CitationField: Story = {
  parameters: { light: true },
  render: () => (
    <div className="atlas" style={{ height: "75vh" }}>
      <Network />
    </div>
  ),
};
