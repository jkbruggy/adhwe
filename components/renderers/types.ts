// Shared props for every per-type module renderer.
export interface RendererProps {
  moduleId: number;
  config: Record<string, unknown> | null;
  today: string; // NY date string
  onMilestone: () => void; // fire when the module becomes complete for today
  onCanned: () => void; // fire on a positive log that doesn't complete it
}
