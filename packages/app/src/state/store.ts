import { configureStore } from '@reduxjs/toolkit';

import { runSlice } from './run/runSlice';
import { sourceSlice } from './source/sourceSlice';

export const store = configureStore({
  reducer: {
    [runSlice.reducerPath]: runSlice.reducer,
    [sourceSlice.reducerPath]: sourceSlice.reducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
