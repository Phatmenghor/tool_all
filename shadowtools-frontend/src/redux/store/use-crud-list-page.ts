"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ActionCreatorWithPayload } from "@reduxjs/toolkit";
import { ModalMode } from "@/constants/app-resource/status/status";
import { useDebounce } from "@/utils/debounce/debounce";
import { showToast } from "@/components/shared/common/show-toast";
import { usePagination } from "@/redux/store/use-pagination";
import { AppDispatch } from "@/redux/store";

interface Options<T extends { id: string }, F extends { search: string; pageNo: number }> {
  baseRoute: string;
  filters: F;
  pagination: { currentPage: number };
  contentLength: number;
  dispatch: AppDispatch;
  setPageNo: ActionCreatorWithPayload<number>;
  /** Dispatches the list thunk for the given (debounced) filters. */
  fetchList: (filters: F, debouncedSearch: string) => unknown;
  /** Extra values that should re-trigger the fetch (e.g. status filter). */
  deps?: unknown[];
  remove?: (id: string) => Promise<unknown>;
  itemLabel: (item: T) => string;
  entityName: string;
}

/**
 * The list-page plumbing every E_MENU master-data page repeats: URL <-> Redux page sync, debounced fetch,
 * create/edit/detail modal state and the delete-with-"go back a page if it was the last row" flow.
 */
export function useCrudListPage<T extends { id: string }, F extends { search: string; pageNo: number }>(o: Options<T, F>) {
  const searchParams = useSearchParams();
  const debouncedSearch = useDebounce(o.filters.search, 400);

  const [modal, setModal] = useState({ isOpen: false, mode: ModalMode.CREATE_MODE, id: "" });
  const [detail, setDetail] = useState({ isOpen: false, id: "" });
  const [del, setDel] = useState<{ isOpen: boolean; item: T | null }>({ isOpen: false, item: null });
  const [isDeleting, setIsDeleting] = useState(false);

  const { updateUrlWithPage, handlePageChange } = usePagination({ baseRoute: o.baseRoute, defaultPageSize: 15 });

  useEffect(() => {
    const page = Number(searchParams.get("pageNo")) || 1;
    if (page !== o.pagination.currentPage) o.dispatch(o.setPageNo(page));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    o.fetchList(o.filters, debouncedSearch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o.dispatch, debouncedSearch, o.filters.pageNo, ...(o.deps ?? [])]);

  const handlers = useMemo(
    () => ({
      openCreate: () => setModal({ isOpen: true, mode: ModalMode.CREATE_MODE, id: "" }),
      openEdit: (item: T) => setModal({ isOpen: true, mode: ModalMode.UPDATE_MODE, id: item.id }),
      openDetail: (item: T) => setDetail({ isOpen: true, id: item.id }),
      openDelete: (item: T) => setDel({ isOpen: true, item }),
      closeModal: () => setModal({ isOpen: false, mode: ModalMode.CREATE_MODE, id: "" }),
      closeDetail: () => setDetail({ isOpen: false, id: "" }),
      closeDelete: () => setDel({ isOpen: false, item: null }),
    }),
    []
  );

  const confirmDelete = async () => {
    if (!del.item || !o.remove) return;
    setIsDeleting(true);
    try {
      await o.remove(del.item.id);
      showToast.success(`${o.entityName} "${o.itemLabel(del.item)}" deleted successfully`);
      handlers.closeDelete();
      if (o.contentLength === 1 && o.pagination.currentPage > 1) {
        const prev = o.pagination.currentPage - 1;
        o.dispatch(o.setPageNo(prev));
        updateUrlWithPage(prev);
      }
    } catch (error) {
      showToast.error((error as string) || `Failed to delete ${o.entityName.toLowerCase()}`);
    } finally {
      setIsDeleting(false);
    }
  };

  return { modal, detail, del, isDeleting, handlers, confirmDelete, handlePageChange };
}
