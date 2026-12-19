/**
 * The shared component library (phase R3). Radix primitives for behaviour, theme tokens for every colour
 * (components/ui/ui.css). Import from "@/components/ui".
 *
 * Client-only pieces (dialogs, tooltips, tabs, carousel, lightbox, command palette, fields) carry "use client"
 * themselves, so server components can render them directly.
 */
export { cn } from "./cn";
export { Button, type ButtonProps, type ButtonVariant, type ButtonSize } from "./button";
export { IconButton, type IconButtonProps } from "./icon-button";
export { Tooltip } from "./tooltip";
export { Badge, Chip, type Tone } from "./badge";
export { Card, CardMedia, CardBody, CardTitle, CardMeta } from "./card";
export { Field, Input, TextArea, Select, Checkbox, Switch } from "./field";
export { Dialog, DialogTrigger, DialogClose, DialogContent, DialogFooter, SheetContent } from "./dialog";
export { Tabs, type TabItem } from "./tabs";
export { Skeleton, Callout, EmptyState } from "./feedback";
export { Container, Section } from "./layout";
export { DeviceFrame } from "./device-frame";
export { Lightbox, type LightboxProps } from "./lightbox";
export { Carousel } from "./carousel";
export { Menu, MenuItem, MenuLabel, MenuSeparator, Popover } from "./menu";
export { CommandPalette, type CommandEntry, type CommandGroupData } from "./command-palette";
export { PortalHost, ThemeRoot, usePortalContainer } from "./portal";
export { useReducedMotion, useReveal, scrollBehaviour } from "./motion";
