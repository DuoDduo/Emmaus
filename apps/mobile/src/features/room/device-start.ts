let starting = 0;

/** Runs something that turns on a device. Android pauses the app while it asks for
 * permission, which must not be taken for the person leaving the app. */
export async function whileStarting<T>(action: () => Promise<T>): Promise<T> {
  starting += 1;
  try {
    return await action();
  } finally {
    starting -= 1;
  }
}

export const isStartingDevice = () => starting > 0;
