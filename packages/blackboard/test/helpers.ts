export async function readFixture(name: string): Promise<string> {
  const file = Bun.file(new URL('./fixtures/' + name, import.meta.url));
  return file.text();
}

export async function readFixtureJson<T>(name: string): Promise<T> {
  return JSON.parse(await readFixture(name)) as T;
}
