"""Optional independent interval searches. Input is validated by properties.mjs."""
import json
import os
import sys
import tempfile


def solve_z3(low, high, lower, upper):
    import z3

    x = z3.Int("x")
    solver = z3.Solver()
    solver.set(timeout=1000)
    solver.add(low <= x, x <= high, z3.Or(x < lower, x > upper))
    status = solver.check()
    if status == z3.unsat:
        return None
    if status != z3.sat:
        raise RuntimeError("Z3 could not decide the property")
    return solver.model()[x].as_long()


def solve_hypothesis(low, high, lower, upper):
    from hypothesis import find, settings, strategies as st
    from hypothesis.errors import NoSuchExample

    inputs = st.one_of(st.sampled_from([low, high]), st.integers(low, high))
    options = settings(max_examples=100, derandomize=True, database=None, deadline=None)
    try:
        return find(inputs, lambda x: not lower <= x <= upper, settings=options)
    except NoSuchExample:
        return None


if __name__ == "__main__":
    solve = {"z3": solve_z3, "hypothesis": solve_hypothesis}[sys.argv[1]]
    with tempfile.TemporaryDirectory() as storage:
        os.environ["HYPOTHESIS_STORAGE_DIRECTORY"] = storage
        print(json.dumps([solve(*a, *b) for a, b in json.load(sys.stdin)]))
