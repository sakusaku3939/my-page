import Head from "next/head";
import { useEffect, useState } from "react";
import common from "@/styles/common.module.css";
import index from "./index.module.css";
import HamburgerMenu from "@/components/molecule/HamburgerMenu/HamburgerMenu";
import { FooterMenu } from "@/components/molecule/Menu/Menu";
import { BackgroundWrapper } from "@/components/atom/BackgroundWrapper/BackgroundWrapper";
import { SkillSelector } from "@/components/organism/SkillSelector/SkillSelector";
import { toggleSkillNames } from "@/components/organism/SkillSelector/selection";
import { buildArchiveUrl, isExternal, parseSkillManifest } from "@/model/SkillManifest";
import type { SkillManifest } from "@/model/SkillManifest";

const DISTRIBUTION_BASE_URL = "https://sakusaku3939.github.io/agent-skills";
const MANIFEST_URL = `${DISTRIBUTION_BASE_URL}/manifest.json`;
const INSTALLER_URL = `${DISTRIBUTION_BASE_URL}/install.sh`;
const WINDOWS_INSTALLER_URL = `${DISTRIBUTION_BASE_URL}/install.ps1`;
const PLATFORMS = [
  { id: "unix", label: "macOS / Linux" },
  { id: "windows", label: "Windows" },
] as const;
const SKILLS_SOURCE_URL = "https://github.com/sakusaku3939/agent-skills/tree/main/skills";

const formatSize = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;

const CommandBlock = ({ command, disabled = false }: { command: string; disabled?: boolean }) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    if (disabled) return;
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
    } catch (error) {
      console.error("コマンドのコピーに失敗しました:", error);
    }
  };

  return (
    <div className={index.commandBlock}>
      <pre className={index.pre}>
        <code>{command}</code>
      </pre>
      <button type="button" className={index.copyButton} onClick={handleCopy} disabled={disabled}>
        {copied ? "コピーしました" : "コピー"}
      </button>
    </div>
  );
};

const Index = () => {
  const [manifest, setManifest] = useState<SkillManifest | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [platform, setPlatform] = useState<"unix" | "windows">("unix");

  useEffect(() => {
    const controller = new AbortController();

    const loadSkills = async () => {
      try {
        const response = await fetch(MANIFEST_URL, { signal: controller.signal });
        if (!response.ok) throw new Error(`manifest request failed: ${response.status}`);

        const parsedManifest = parseSkillManifest(await response.json());
        if (parsedManifest === null) throw new Error("invalid manifest");

        setManifest(parsedManifest);
        setSelected([...parsedManifest.skills, ...parsedManifest.externalSkills].map((skill) => skill.name));
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setLoadFailed(true);
      }
    };

    void loadSkills();
    return () => controller.abort();
  }, []);

  const skills = manifest ? [...manifest.skills, ...manifest.externalSkills] : null;

  const allSelected = skills !== null && skills.length > 0 && selected.length === skills.length;

  const toggleSkills = (names: string[]) => {
    setSelected((current) => toggleSkillNames(current, names));
  };

  const toggleAll = () => {
    setSelected(allSelected ? [] : (skills ?? []).map((skill) => skill.name));
  };

  // 通常インストールは全件が既定。manifest の並び順で、未選択の項目だけを除外する。
  const excludedSkills =
    skills
      ?.filter((skill) => !selected.includes(skill.name))
      .map((skill) => skill.name)
      ?? [];
  const hasInstallTargets = skills === null || skills.length === 0 || selected.length > 0;
  const installOptions = excludedSkills.map((name) => ` --exclude ${name}`).join("");
  const installerPath = platform === "windows" ? '"$HOME\\install.ps1"' : "~/install.sh";
  const runInstaller = platform === "windows"
    ? `powershell.exe -NoProfile -ExecutionPolicy Bypass -File ${installerPath}`
    : `sh ${installerPath}`;
  const downloadInstaller = platform === "windows"
    ? `Invoke-WebRequest -Uri ${WINDOWS_INSTALLER_URL} -OutFile ${installerPath}`
    : `curl -fsSL ${INSTALLER_URL} -o ${installerPath}`;
  const installCommand = hasInstallTargets
    ? `${downloadInstaller}\n${runInstaller}${installOptions}`
    : "インストール対象のスキルを選択してください";

  return (
    <>
      <Head>
        <title>Aokiti | Agent Skills</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta
          name="description"
          content="ローカルの Claude Code / Codex にインストールできる Agent Skills の配布ページ"
        />
        <link rel="icon" href="/favicon.ico" />
      </Head>
      <BackgroundWrapper>
        <HamburgerMenu />
        <h1 className={common.pageTitle}>Agent Skills</h1>

        <section className={common.section}>
          <p className={index.lead}>
            ローカルの Claude Code / Codex で使える Agent Skills を配布しています。
            インストーラは <code className={index.code}>~/.claude/skills/</code> と{" "}
            <code className={index.code}>~/.agents/skills/</code> にスキルを配置します。
          </p>

          <h2 className={common.h2}>インストール</h2>
          <div className={index.installation}>
            <div className={index.platformTabs} role="tablist" aria-label="インストール先のOS">
              {PLATFORMS.map(({ id, label }, position) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`platform-tab-${id}`}
                  aria-selected={platform === id}
                  aria-controls="installation-panel"
                  tabIndex={platform === id ? 0 : -1}
                  className={index.platformTab}
                  onClick={() => setPlatform(id)}
                  onKeyDown={(event) => {
                    let nextPosition: number;
                    switch (event.key) {
                      case "ArrowRight": nextPosition = (position + 1) % PLATFORMS.length; break;
                      case "ArrowLeft": nextPosition = (position + PLATFORMS.length - 1) % PLATFORMS.length; break;
                      case "Home": nextPosition = 0; break;
                      case "End": nextPosition = PLATFORMS.length - 1; break;
                      default: return;
                    }
                    event.preventDefault();
                    const nextPlatform = PLATFORMS[nextPosition].id;
                    setPlatform(nextPlatform);
                    event.currentTarget.parentElement
                      ?.querySelector<HTMLButtonElement>(`#platform-tab-${nextPlatform}`)?.focus();
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <div
              id="installation-panel"
              role="tabpanel"
              aria-labelledby={`platform-tab-${platform}`}
              tabIndex={0}
              className={index.installationPanel}
            >
              <div className={index.installationNote}>
                {platform === "windows" ? (
                  <ol className={index.installationSteps}>
                    <li>スタートメニューでWindows PowerShellを検索し、右クリックして<strong>「管理者として実行」</strong>を選択して起動します。</li>
                    <li>GitHub CLI、Windows PowerShell 5.1以降、Python 3.10以降が必要です。事前に <code className={index.code}>python --version</code> で動作を確認してください。</li>
                    <li>未認証の場合はブラウザが開くので、GitHub認証を完了してください。</li>
                  </ol>
                ) : (
                  <p>GitHub CLI、curl、tar、python3、shasumまたはsha256sumが必要です。 未認証の場合はブラウザが開くので、GitHub認証を完了してください。</p>
                )}
              </div>
              <CommandBlock key={platform} command={installCommand} disabled={!hasInstallTargets} />
            </div>
          </div>

          <h2 className={common.h2}>CLI</h2>
          <p className={index.note}>ホームディレクトリに保存したインストーラーを、どのフォルダーからでも実行できます。</p>
          {platform === "windows" && (
            <p className={index.note}>更新前にClaude CodeとCodexを終了してください。</p>
          )}
          <section className={index.cliTask}>
            <h3>更新を確認する</h3>
            <p>本体をダウンロードせずに状態のみ確認します。更新あり・最新・配布停止・意図的除外・未導入を区別し、前回からの新規追加には + を表示します。</p>
            <CommandBlock command={`${runInstaller} --check`} />
          </section>
          <section className={index.cliTask}>
            <h3>導入済みスキルを更新する</h3>
            <p>導入済みのスキルのみを更新します。未導入のスキルは追加されません。</p>
            <CommandBlock command={`${runInstaller} --update`} />
          </section>
          <section className={index.cliTask}>
            <h3>名前を指定して追加する</h3>
            <p>指定した名前のスキルを追加します。除外設定されていた場合は解除されます。</p>
            <CommandBlock command={`${runInstaller} --add even-g2-quickstart`} />
          </section>
          <section className={index.cliTask}>
            <h3>新しく公開されたスキルを追加する</h3>
            <p>直前の check で + が表示された新規スキルのみを追加します。除外設定されたスキルは対象外です。</p>
            <CommandBlock command={`${runInstaller} --add --new`} />
            <p>初回の check またはインストールで比較基準を保存し、次回以降から新規追加の差分を表示します。</p>
          </section>
          <details className={index.cliDetails}>
            <summary>その他の操作</summary>
            <dl className={index.cliReference}>
              <div>
                <dt><code>{runInstaller} --list</code></dt>
                <dd>配布中のスキル一覧を表示します。</dd>
              </div>
              <div>
                <dt><code>{runInstaller} --update even-g2-quickstart</code></dt>
                <dd>指定したスキルのみを更新します。</dd>
              </div>
              <div>
                <dt><code>{runInstaller} --exclude humanizer-ja</code></dt>
                <dd>指定したスキルを除外して残りをインストールします。既存ファイルは削除されず、次回以降も除外を維持します。</dd>
              </div>
              <div>
                <dt><code>{runInstaller} --check --exclude humanizer-ja</code></dt>
                <dd>--check --exclude で、未導入のスキルをインストールせずに除外登録できます。</dd>
              </div>
              <div>
                <dt><code>{runInstaller} --update --target codex</code></dt>
                <dd>配置対象を claude、codex、both（既定）から指定します。</dd>
              </div>
              <div>
                <dt><code>{runInstaller} --update --force</code></dt>
                <dd>既存ファイルを上書きします。--update と併用した場合は最新ファイルを再取得して上書きします。</dd>
              </div>
            </dl>
          </details>

          <h2 className={common.h2}>配布中のスキル</h2>

          {loadFailed ? (
            <p className={index.note}>
              配布データを読み込めませんでした。{" "}
              <a href={DISTRIBUTION_BASE_URL} rel="noopener noreferrer" target="_blank">
                配布データページ
              </a>
              から確認してください。
            </p>
          ) : manifest === null ? (
            <p className={index.note}>配布データを読み込んでいます。</p>
          ) : skills === null || skills.length === 0 ? (
            <p className={index.note}>まだ配布中のスキルはありません。</p>
          ) : (
            <>
              <div className={index.selectorHeader}>
                <span>{selected.length} / {skills.length} 件選択中</span>
                <button type="button" className={index.selectorToggle} onClick={toggleAll}>
                  {allSelected ? "すべて外す" : "すべて選択"}
                </button>
              </div>
              <SkillSelector skills={skills} selected={selected} onToggle={toggleSkills} renderSkill={(skill) => isExternal(skill) ? (
                <article className={index.skill} data-selected={selected.includes(skill.name)}>
                  <header className={index.skillHeader}>
                    <h3 className={index.skillName}>
                      <label className={index.skillChoice}>
                        <input
                          type="checkbox"
                          checked={selected.includes(skill.name)}
                          onChange={() => toggleSkills([skill.name])}
                        />
                        <span>{skill.name}</span>
                      </label>
                    </h3>
                    <span className={index.version}>外部</span>
                  </header>

                  <p className={index.description}>{skill.description}</p>

                  <CommandBlock command={skill.command} />

                  <dl className={index.meta}>
                    <div>
                      <dt>導入</dt>
                      <dd>選択時はインストーラーが上のコマンドを実行します。更新は導入元のCLIで行います。</dd>
                    </div>
                    <div>
                      <dt>参照元</dt>
                      <dd>
                        <a href={skill.source_url} rel="noopener noreferrer" target="_blank">
                          {skill.source_url}
                        </a>
                      </dd>
                    </div>
                  </dl>
                </article>
              ) : (
                <article className={index.skill} data-selected={selected.includes(skill.name)}>
                  <header className={index.skillHeader}>
                    <h3 className={index.skillName}>
                      <label className={index.skillChoice}>
                        <input
                          type="checkbox"
                          checked={selected.includes(skill.name)}
                          onChange={() => toggleSkills([skill.name])}
                        />
                        <span>{skill.name}</span>
                      </label>
                    </h3>
                    <span className={index.version}>{skill.version}</span>
                  </header>

                  <p className={index.description}>{skill.description}</p>

                  <CommandBlock
                    command={`${runInstaller} --manifest ${skill.manifest_url} ${skill.name}`}
                  />

                  <dl className={index.meta}>
                    <div>
                      <dt>SKILL.md（要ログイン）</dt>
                      <dd>
                        <a
                          href={`${SKILLS_SOURCE_URL}/${encodeURIComponent(skill.name)}/SKILL.md`}
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          {`${SKILLS_SOURCE_URL}/${encodeURIComponent(skill.name)}/SKILL.md`}
                        </a>
                      </dd>
                    </div>
                    <div>
                      <dt>サイズ</dt>
                      <dd>{formatSize(skill.size)}</dd>
                    </div>
                    <div>
                      <dt>同梱スクリプト</dt>
                      <dd>{skill.has_scripts ? "あり" : "なし"}</dd>
                    </div>
                    {skill.license && (
                      <div>
                        <dt>ライセンス</dt>
                        <dd>
                          {skill.license}
                          {skill.license_file && "（LICENSE 同梱）"}
                        </dd>
                      </div>
                    )}
                    {skill.source_url && (
                      <div>
                        <dt>参照元</dt>
                        <dd>
                          <a href={skill.source_url} rel="noopener noreferrer" target="_blank">
                            {skill.source_url}
                          </a>
                        </dd>
                      </div>
                    )}
                    <div>
                      <dt>アーカイブ（要ログイン）</dt>
                      <dd>
                        <a
                          href={buildArchiveUrl(manifest.releaseTag, skill.archive)}
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          {skill.archive}
                        </a>
                      </dd>
                    </div>
                    <div>
                      <dt>SHA-256</dt>
                      <dd className={index.hash}>{skill.sha256}</dd>
                    </div>
                  </dl>
                </article>
              )} />
            </>
          )}
        </section>

        <FooterMenu />
      </BackgroundWrapper>
    </>
  );
};

export default Index;
