import { configureStore } from '@reduxjs/toolkit';

import { notationSlice } from './notation/notationSlice';
import { runSlice } from './run/runSlice';
import { sourceSlice } from './source/sourceSlice';

export const store = configureStore({
  reducer: {
    [notationSlice.reducerPath]: notationSlice.reducer,
    [runSlice.reducerPath]: runSlice.reducer,
    [sourceSlice.reducerPath]: sourceSlice.reducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
