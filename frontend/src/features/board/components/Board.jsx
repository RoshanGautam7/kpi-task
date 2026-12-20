import { BoardColumn } from './BoardColumn';

/** Presentational: columns come from the grouping. Drag and drop arrives in Phase 8. */
export function Board({ grouping, tasks, ...cardProps }) {
  return (
    // `relative` keeps screen-reader-only text inside the scroll area.
    <div
      role="region"
      aria-label="Task board"
      // Focusable so keyboard users can scroll the columns.
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      className="relative snap-x overflow-x-auto pb-3"
    >
      <div className="flex w-max items-start gap-3">
        {grouping.columns.map((column) => (
          <BoardColumn
            key={column.value}
            column={column}
            tasks={tasks.filter((task) => task[grouping.value] === column.value)}
            {...cardProps}
          />
        ))}
      </div>
    </div>
  );
}
