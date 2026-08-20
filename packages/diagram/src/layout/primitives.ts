export type NodeId = string;

export interface BinderLine {
  readonly kind: 'binder';
  readonly id: NodeId;
  readonly hint: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
}

export interface VarLine {
  readonly kind: 'var';
  readonly id: NodeId;
  readonly binderId: NodeId | null;
  readonly x: number;
  readonly y: number;
  readonly height: number;
}

export interface AppEdge {
  readonly kind: 'app';
  readonly id: NodeId;
  readonly x: number;
  readonly y: number;
  readonly width: number;
}

export type Primitive = BinderLine | VarLine | AppEdge;

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly primitives: readonly Primitive[];
}
