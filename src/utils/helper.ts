/**
 * Checkes the values lenghts.
 * @param values values list.
 */
export function checkSameLength(...values: number[][]): void {
  if (values.length > 0) {
    const length = values[0].length;

    for (let i = 1; i < values.length; i++) {
      if (values[i].length !== length) {
        throw new Error(`values length at ${i} not ${length}`);
      }
    }
  }
}

/**
 * Subtracts values2 from values1.
 * @param values1 values one.
 * @param values2 values two.
 * @return result array.
 */
export function subtract(values1: number[], values2: number[]): number[] {
  checkSameLength(values1, values2);

  const result = new Array<number>(values1.length);

  for (let i = 0; i < result.length; i++) {
    result[i] = values1[i] - values2[i];
  }

  return result;
}