import { describe, expect, test } from 'bun:test';
import { useNavFixtures } from '@/server/routes/fs/nav.test-util';

const { references, write } = useNavFixtures('refs');

describe('GET /api/fs/nav/references', () => {
  test('it lists the other files that name the symbol, never the declaration', async () => {
    write(
      'refs/java/src/main/java/a/Repo.java',
      'package a;\n\npublic class Repo {\n    public void streamAllSettings() {}\n}\n',
    );
    write(
      'refs/java/src/main/java/a/Service.java',
      'package a;\n\npublic class Service {\n    void run(Repo repo) {\n        repo.streamAllSettings();\n    }\n}\n',
    );
    write(
      'refs/java/src/test/java/a/RepoTest.java',
      'package a;\n\nclass RepoTest {\n    void test() {\n        new Repo().streamAllSettings();\n    }\n}\n',
    );

    const result = await references('refs/java', 'java', 'streamAllSettings');
    expect(result.locations.map((entry) => `${entry.path}:${entry.line}`).sort()).toEqual([
      'src/main/java/a/Service.java:5',
      'src/test/java/a/RepoTest.java:5',
    ]);
  });

  test('a mention in a comment is not a reference', async () => {
    write(
      'refs/java/src/main/java/a/Repo.java',
      'package a;\n\npublic class Repo {\n    public void streamAllSettings() {}\n}\n',
    );
    write(
      'refs/java/src/main/java/a/Notes.java',
      'package a;\n\nclass Notes {\n    // streamAllSettings is documented elsewhere\n    String text = "streamAllSettings";\n}\n',
    );

    const result = await references('refs/java', 'java', 'streamAllSettings');
    expect(result.locations).toEqual([]);
  });
});
