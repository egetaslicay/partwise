import { combineReducers, configureStore } from "@reduxjs/toolkit";
import { useDispatch, useSelector, useStore } from "react-redux";
import { changeDraft } from "./change-draft";
import { explorer } from "./explorer";
import { live } from "./live";

const reducer = combineReducers({ explorer: explorer.reducer, changeDraft: changeDraft.reducer, live: live.reducer });

// A new store per request on the server, one per tab in the browser.
export const makeStore = (preloaded?: Partial<RootState>) => configureStore({ reducer, preloadedState: preloaded });

export type RootState = ReturnType<typeof reducer>;
export type AppStore = ReturnType<typeof makeStore>;
export type AppDispatch = AppStore["dispatch"];

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
export const useAppStore = useStore.withTypes<AppStore>();
