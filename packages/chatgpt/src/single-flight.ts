export function createSingleFlight<T>() {
  const state: { inFlight?: Promise<T> } = {};

  return (operation: () => Promise<T>): Promise<T> => {
    if (!state.inFlight) {
      const current = operation();
      state.inFlight = current;
      void current
        .finally(() => {
          if (state.inFlight === current) state.inFlight = undefined;
        })
        .catch(() => {});
    }
    return state.inFlight!;
  };
}
