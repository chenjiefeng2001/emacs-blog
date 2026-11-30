import type { ListingItem } from "@/shared/types";
import { workspaceStore } from "@/stores/workspaceStore";
import {
  openPath,
  openRoutePath,
  switchToBuffer,
} from "@/runtime/buffer/bufferManager";
import { openCategoryListing, openTagListing } from "@/features/listingService";
import { runSearch } from "@/features/searchService";

/**
 * Activate a generic listing item. Shared by the keyboard command and by
 * mouse clicks in ListingView so both paths behave identically.
 */
export function activateListingItem(item: ListingItem | undefined): boolean {
  if (!item) return false;

  if (item.action) {
    switch (item.action.type) {
      case "buffer":
        switchToBuffer(item.action.value, true);
        return true;
      case "category":
        openCategoryListing(item.action.value);
        return true;
      case "tag":
        openTagListing(item.action.value);
        return true;
      case "search":
        void runSearch(item.action.value);
        return true;
    }
  }

  if (item.path) {
    openPath(item.path);
    return true;
  }

  if (item.route) {
    if (openRoutePath(item.route)) return true;
    workspaceStore.getState().pushMessage(`Cannot open route: ${item.route}`, "error");
    return false;
  }

  return false;
}
