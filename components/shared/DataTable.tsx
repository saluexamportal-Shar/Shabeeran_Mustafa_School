'use client'

import * as React from 'react'
import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  SortingState,
  VisibilityState,
  useReactTable,
} from '@tanstack/react-table'
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Search,
  X,
  SlidersHorizontal,
  Columns,
  Inbox,
} from 'lucide-react'
import { cn } from '@/lib/cn'
import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { Skeleton } from '@/components/ui/Skeleton'

interface DataTableProps<TData> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  columns: ColumnDef<TData, any>[]
  data: TData[]
  searchKey?: string
  searchPlaceholder?: string
  filterSlot?: React.ReactNode
  actionsSlot?: React.ReactNode
  isLoading?: boolean
  emptyTitle?: string
  emptyDescription?: string
  zebra?: boolean
  stickyHeader?: boolean
  showDensityToggle?: boolean
  showColumnVisibility?: boolean
  className?: string
}

export function DataTable<TData>({
  columns,
  data,
  searchKey,
  searchPlaceholder = 'Search records...',
  filterSlot,
  actionsSlot,
  isLoading = false,
  emptyTitle = 'No records found',
  emptyDescription = 'There are no items matching your criteria.',
  zebra = true,
  stickyHeader = true,
  showDensityToggle = true,
  showColumnVisibility = true,
  className,
}: DataTableProps<TData>) {
  // TanStack Table v8 updates its table instance in place on each render.
  'use no memo'

  const [sorting, setSorting] = React.useState<SortingState>([])
  const [globalFilter, setGlobalFilter] = React.useState('')
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>({})
  const [density, setDensity] = React.useState<'normal' | 'compact'>('normal')
  const [showColMenu, setShowColMenu] = React.useState(false)

  // eslint-disable-next-line react-hooks/incompatible-library -- This component explicitly opts out of compiler memoization above.
  const table = useReactTable({
    data,
    columns,
    state: {
      sorting,
      globalFilter,
      columnVisibility,
    },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    initialState: {
      pagination: {
        pageSize: 10,
      },
    },
  })

  const colMenuRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (colMenuRef.current && !colMenuRef.current.contains(e.target as Node)) {
        setShowColMenu(false)
      }
    }
    if (showColMenu) {
      document.addEventListener('mousedown', handleOutsideClick)
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [showColMenu])

  return (
    <div className={cn('space-y-4', className)}>
      {/* Top Toolbar: Search + Filters + Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-0">
          {searchKey !== undefined && (
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
              <input
                placeholder={searchPlaceholder}
                value={globalFilter ?? ''}
                onChange={(e) => setGlobalFilter(e.target.value)}
                className="w-full h-10 pl-9.5 pr-8 bg-background border border-border rounded-[10px] text-sm text-foreground placeholder:text-muted focus:outline-none focus:border-primary focus:ring-3 focus:ring-primary/15 transition-all shadow-2xs"
              />
              {globalFilter && (
                <button
                  type="button"
                  onClick={() => setGlobalFilter('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-muted hover:text-foreground rounded transition-colors"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {filterSlot}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Density toggle */}
          {showDensityToggle && (
            <button
              type="button"
              onClick={() => setDensity(density === 'normal' ? 'compact' : 'normal')}
              className={cn(
                'h-10 px-3 rounded-[10px] border border-border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-2xs',
                density === 'compact'
                  ? 'bg-primary-tint text-primary border-primary/30'
                  : 'bg-card text-secondary hover:text-foreground hover:bg-muted/20'
              )}
              title="Toggle table row density"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {density === 'compact' ? 'Compact' : 'Normal'}
              </span>
            </button>
          )}

          {/* Column Visibility dropdown */}
          {showColumnVisibility && (
            <div className="relative" ref={colMenuRef}>
              <button
                type="button"
                onClick={() => setShowColMenu(!showColMenu)}
                className={cn(
                  'h-10 px-3 rounded-[10px] border border-border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-2xs',
                  showColMenu
                    ? 'bg-primary-tint text-primary border-primary/30'
                    : 'bg-card text-secondary hover:text-foreground hover:bg-muted/20'
                )}
                title="Customize table columns"
              >
                <Columns className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Columns</span>
              </button>

              {showColMenu && (
                <div className="absolute right-0 top-full mt-1.5 z-30 w-52 bg-card rounded-card border border-border shadow-float p-2 text-xs space-y-1 animate-in fade-in zoom-in-95">
                  <p className="px-2 py-1 font-heading font-semibold text-secondary uppercase tracking-wider text-xs">
                    Toggle Columns
                  </p>
                  <div className="max-h-60 overflow-y-auto space-y-0.5">
                    {table
                      .getAllLeafColumns()
                      .filter((col) => col.getCanHide())
                      .map((col) => {
                        const headerValue = col.columnDef.header
                        const headerLabel =
                          typeof headerValue === 'string'
                            ? headerValue
                            : col.id
                        return (
                          <label
                            key={col.id}
                            className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-muted/30 cursor-pointer select-none text-foreground"
                          >
                            <input
                              type="checkbox"
                              checked={col.getIsVisible()}
                              onChange={col.getToggleVisibilityHandler()}
                              className="rounded border-border text-primary focus:ring-primary w-3.5 h-3.5"
                            />
                            <span className="capitalize truncate">{headerLabel}</span>
                          </label>
                        )
                      })}
                  </div>
                </div>
              )}
            </div>
          )}

          {actionsSlot}
        </div>
      </div>

      {/* Table Container */}
      <div className="rounded-card border border-border bg-card shadow-card overflow-hidden">
        <div className="overflow-x-auto relative">
          <table className="w-full text-sm text-left border-collapse">
            <thead
              className={cn(
                'bg-muted/40 border-b border-border text-secondary font-heading font-bold text-xs uppercase tracking-wider',
                stickyHeader && 'sticky top-0 z-10 backdrop-blur-md bg-muted/70'
              )}
            >
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    const canSort = header.column.getCanSort()
                    const sortDirection = header.column.getIsSorted()

                    return (
                      <th
                        key={header.id}
                        className={cn(
                          'select-none transition-colors whitespace-nowrap',
                          density === 'compact' ? 'px-3.5 py-2.5' : 'px-4 py-3.5',
                          canSort ? 'cursor-pointer hover:bg-muted/60' : ''
                        )}
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        <div className="flex items-center gap-1.5">
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {canSort && (
                            <span className="text-muted">
                              {sortDirection === 'asc' ? (
                                <ArrowUp className="w-3.5 h-3.5 text-primary" />
                              ) : sortDirection === 'desc' ? (
                                <ArrowDown className="w-3.5 h-3.5 text-primary" />
                              ) : (
                                <ArrowUpDown className="w-3.5 h-3.5 opacity-60" />
                              )}
                            </span>
                          )}
                        </div>
                      </th>
                    )
                  })}
                </tr>
              ))}
            </thead>

            <tbody className="divide-y divide-border/60">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={`loading-row-${i}`} className="animate-pulse">
                    {columns.map((_, j) => (
                      <td
                        key={`loading-cell-${j}`}
                        className={density === 'compact' ? 'px-3.5 py-2.5' : 'px-4 py-3.5'}
                      >
                        <Skeleton className="h-4 w-3/4 rounded" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : table.getRowModel().rows?.length ? (
                table.getRowModel().rows.map((row, index) => {
                  const isEven = index % 2 === 0
                  return (
                    <tr
                      key={row.id}
                      className={cn(
                        'transition-colors duration-150',
                        zebra && !isEven ? 'bg-muted/15' : 'bg-card',
                        'hover:bg-primary-tint/30'
                      )}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <td
                          key={cell.id}
                          className={cn(
                            'text-foreground transition-colors',
                            density === 'compact' ? 'px-3.5 py-2.5 text-xs' : 'px-4 py-3.5 text-sm'
                          )}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  )
                })
              ) : (
                <tr>
                  <td colSpan={columns.length} className="py-12">
                    <EmptyState
                      icon={Inbox}
                      title={emptyTitle}
                      description={emptyDescription}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Footer / Pagination */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-border bg-muted/20 text-xs text-secondary">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="font-medium">Rows per page:</span>
              <select
                value={table.getState().pagination.pageSize}
                onChange={(e) => table.setPageSize(Number(e.target.value))}
                className="border border-border rounded-[8px] px-2.5 py-1.5 bg-card text-foreground font-medium text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer shadow-2xs"
              >
                {[10, 20, 50, 100].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </div>

            <span className="tabular-nums font-medium text-secondary">
              Showing{' '}
              <strong className="text-foreground">
                {table.getRowModel().rows.length > 0
                  ? table.getState().pagination.pageIndex * table.getState().pagination.pageSize + 1
                  : 0}
              </strong>
              -
              <strong className="text-foreground">
                {Math.min(
                  (table.getState().pagination.pageIndex + 1) * table.getState().pagination.pageSize,
                  table.getFilteredRowModel().rows.length
                )}
              </strong>{' '}
              of <strong className="text-foreground">{table.getFilteredRowModel().rows.length}</strong>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="tabular-nums font-medium mr-2">
              Page {table.getState().pagination.pageIndex + 1} of{' '}
              {Math.max(1, table.getPageCount())}
            </span>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => table.setPageIndex(0)}
              disabled={!table.getCanPreviousPage()}
              className="h-9 w-9 p-0 min-w-0"
              title="First page"
            >
              <ChevronsLeft className="w-4 h-4" />
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage()}
              className="h-9 w-9 p-0 min-w-0"
              title="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage()}
              className="h-9 w-9 p-0 min-w-0"
              title="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => table.setPageIndex(table.getPageCount() - 1)}
              disabled={!table.getCanNextPage()}
              className="h-9 w-9 p-0 min-w-0"
              title="Last page"
            >
              <ChevronsRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
