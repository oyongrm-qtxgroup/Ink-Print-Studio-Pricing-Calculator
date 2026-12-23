import { describe, expect, it } from "vitest";
import { makeCover, newPhotoPath, PhotosChangedError, photosToSave, removePhoto, replacePhoto, unusedPhotos } from "./photos";

describe("a product's photos, the cover first", () => {
  it("make cover moves a photo to the front and keeps the others in order", () => {
    expect(makeCover(["a", "b", "c"], 2)).toEqual(["c", "a", "b"]);
  });

  it("replace keeps the photo's place", () => {
    expect(replacePhoto(["a", "b"], 1, "x")).toEqual(["a", "x"]);
  });

  it("removing the cover makes the next photo the cover", () => {
    expect(removePhoto(["a", "b", "c"], 0)).toEqual(["b", "c"]);
  });

  it("the list she had is left as it was, for Undo", () => {
    const had = ["a", "b", "c"];
    makeCover(had, 2);
    replacePhoto(had, 1, "x");
    removePhoto(had, 0);
    expect(had).toEqual(["a", "b", "c"]);
  });

  it("unused photos are the old and the added ones that are not on the product now", () => {
    expect(unusedPhotos(["a", "b"], ["x", "y"], ["a", "y"])).toEqual(["b", "x"]);
  });

  it("a new photo gets its own path in her folder, which the database requires", () => {
    const path = newPhotoPath("user", "product");
    expect(path).toMatch(/^user\/product\/\d+-[0-9a-z]+\.jpg$/);
    expect(newPhotoPath("user", "product")).not.toBe(path);
  });
});

describe("the photo list to save, when another device may have changed it", () => {
  it("keeps the saved list when she did not touch the photos", () => {
    expect(photosToSave(["a"], ["a"], ["a", "laptop"])).toEqual(["a", "laptop"]);
  });

  it("saves her list when the saved one is still the one she started from", () => {
    expect(photosToSave(["b", "a"], ["a", "b"], ["a", "b"])).toEqual(["b", "a"]);
  });

  it("takes her list as saved when only the answer was lost", () => {
    expect(photosToSave(["a", "b"], ["a"], ["a", "b"])).toEqual(["a", "b"]);
  });

  it("without the list she started from, never takes a saved photo off", () => {
    expect(photosToSave(["a"], undefined, ["a"])).toEqual(["a"]);
    expect(() => photosToSave(["a"], undefined, ["a", "laptop"])).toThrow(PhotosChangedError);
  });

  it("refuses when both changed", () => {
    expect(() => photosToSave(["b"], ["a", "b"], ["a", "b", "laptop"])).toThrow(PhotosChangedError);
  });
});
