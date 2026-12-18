// Import only from a trusted host. All three values are in cents.
export const credit = {
  id: "credit",
  inputs: ["subtotal", "shipping", "credit"].map((name) => ({
    file: name + ".json",
    pointer: "/cents",
  })),
  test([price, shipping, limit]) {
    const total = price + shipping;
    if (
      ![price, shipping, limit, total].every(
        (n) => Number.isSafeInteger(n) && n >= 0,
      )
    )
      throw Error("Expected nonnegative safe integers");
    return total <= limit;
  },
};
