/**
 * Paginação do GET /projects. `maxPage` existe para um número absurdo receber
 * 400 em vez de estourar o OFFSET.
 */
export const PROJECT_PAGINATION = {
  defaultLimit: 10,
  maxLimit: 50,
  maxPage: 1_000_000,
} as const;
