import { create } from 'zustand'

/** Estado de UI ligero y transversal (Zustand). Los datos remotos viven en TanStack Query. */

type SearchViewMode = 'list' | 'map'

interface UiState {
  /** Vista activa en la búsqueda móvil (en desktop se muestran ambas) */
  searchViewMode: SearchViewMode
  setSearchViewMode: (mode: SearchViewMode) => void
  /** Tarjeta/marcador resaltado al hacer hover (sincronía lista ↔ mapa) */
  highlightedPropertyId: string | null
  setHighlightedPropertyId: (id: string | null) => void
}

export const useUiStore = create<UiState>((set) => ({
  searchViewMode: 'list',
  setSearchViewMode: (mode) => set({ searchViewMode: mode }),
  highlightedPropertyId: null,
  setHighlightedPropertyId: (id) => set({ highlightedPropertyId: id }),
}))
