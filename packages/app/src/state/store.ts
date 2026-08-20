import { configureStore } from '@reduxjs/toolkit';

import { sourceSlice } from './source/sourceSlice';

export const store = configureStore({
  reducer: {
    [sourceSlice.reducerPath]: sourceSlice.reducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
