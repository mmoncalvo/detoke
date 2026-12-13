import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core';
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { type ReactNode, type SyntheticEvent, useRef } from 'react';
import { cn } from '@/lib/utils';

const position = (items: string[], id: string | number) => items.indexOf(String(id)) + 1;

/** Screen reader texts in Spanish (dnd-kit ships them in English). */
const accessibility = (items: string[]) => ({
  screenReaderInstructions: { draggable: 'Para mover una foto, presioná espacio o enter, usá las flechas para elegir el lugar y volvé a presionar espacio o enter para soltarla. Escape cancela.' },
  announcements: {
    onDragStart: ({ active }) => `Tomaste la foto ${position(items, active.id)} de ${items.length}.`,
    onDragOver: ({ over }) => (over ? `Lugar ${position(items, over.id)} de ${items.length}.` : undefined),
    onDragEnd: ({ over }) => (over ? `Foto soltada en el lugar ${position(items, over.id)} de ${items.length}.` : 'Foto soltada.'),
    onDragCancel: () => 'Se canceló el movimiento.',
  } satisfies Announcements,
});

/** Spread on buttons inside a tile so pressing them does not start a drag. */
export const noDrag = {
  onMouseDown: (e: SyntheticEvent) => e.stopPropagation(),
  onTouchStart: (e: SyntheticEvent) => e.stopPropagation(),
  onKeyDown: (e: SyntheticEvent) => e.stopPropagation(),
};

/**
 * A list of image paths the user can reorder by dragging, with the mouse, by touch (long press, so the page
 * still scrolls) or with the keyboard. `items` must be unique; `onReorder` gets the new order.
 */
export function SortableImages({ items, onReorder, className, itemClassName, children }: {
  items: string[];
  onReorder: (items: string[]) => void;
  className?: string;
  itemClassName?: string;
  children: (item: string, index: number) => ReactNode;
}) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // A drag ends with a mouseup/touchend on the tile, and the browser then fires a click: skip it, so
  // dropping a photo does not also open it.
  const draggedAt = useRef(0);
  const markDragged = () => { draggedAt.current = Date.now(); };
  const skipClickAfterDrag = (e: SyntheticEvent) => {
    if (Date.now() - draggedAt.current < 400) { e.preventDefault(); e.stopPropagation(); }
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    markDragged();
    if (!over || active.id === over.id) return;
    onReorder(arrayMove(items, items.indexOf(String(active.id)), items.indexOf(String(over.id))));
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd} onDragCancel={markDragged} accessibility={accessibility(items)}>
      <SortableContext items={items} strategy={rectSortingStrategy}>
        <div className={className} onClickCapture={skipClickAfterDrag}>
          {items.map((item, index) => (
            <SortableTile key={item} id={item} className={itemClassName}>{children(item, index)}</SortableTile>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}

function SortableTile({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
      aria-roledescription="foto ordenable"
      onContextMenu={(e) => e.preventDefault()}
      className={cn(
        'relative cursor-grab touch-manipulation select-none outline-none [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 [&_img]:pointer-events-none',
        isDragging && 'z-10 cursor-grabbing opacity-90 shadow-lg ring-2 ring-primary/40',
        className,
      )}
    >
      {children}
    </div>
  );
}
