import {
  addDependenciesToPackageJson,
  formatFiles,
  generateFiles,
  GeneratorCallback,
  joinPathFragments,
  names,
  readProjectConfiguration,
  Tree,
  updateJson,
  updateProjectConfiguration,
} from '@nx/devkit';
import { applicationGenerator, E2eTestRunner } from '@nx/angular/generators';
import { execSync } from 'child_process';
import * as ora from 'ora';

import processParams, { GeneratorParameter } from '../shared/parameters.utils';
import {
  configurePreCommit,
  configureQualityChecks,
  applicationNames,
  safeReplace,
} from '@onecx/generator-utils';
import { GeneratorProcessor } from '../shared/generator.utils';
import { AngularGeneratorSchema } from './schema';
import { GeneralOpenAPIStep } from './steps/general-openapi.step';

// set default options for the generator
const PARAMETERS: GeneratorParameter<AngularGeneratorSchema>[] = [
  {
    key: 'standalone',
    type: 'boolean',
    required: 'never',
    default: false,
  },
  {
    key: 'chatty',
    type: 'boolean',
    required: 'never',
    default: false,
  }
];

export async function angularGenerator(
  tree: Tree,
  options: AngularGeneratorSchema
): Promise<GeneratorCallback> {
  function log(command: unknown) {
    if (options.chatty) {
      console.log('');
      console.log('generate angular ==> ' + command);
    }
  }
  const parameters = await processParams<AngularGeneratorSchema>(
    PARAMETERS,
    options
  );
  Object.assign(options, parameters);
  const appNames = applicationNames(options);

  const spinner = ora('Adding Angular').start();
  const directory = '.';

  const applicationGeneratorCallback = await applicationGenerator(tree, {
    name: appNames.applicationName,
    directory: directory,
    style: 'scss',
    tags: ``,
    routing: false,
    projectNameAndRootFormat: 'as-provided',
    e2eTestRunner: E2eTestRunner.None,
  });

  tree.delete(`${directory}/src/app/nx-welcome.component.ts`);
  tree.delete(`${directory}/src/app/app.config.ts`);
  tree.delete(`${directory}/src/assets/.gitkeep`);

  generateFiles(
    tree,
    joinPathFragments(__dirname, './files'),
    `${directory}/`,
    {
      ...options,
      className: names(options.name).className,
      ...appNames,
      fileName: names(options.name).fileName,
      constantName: names(options.name).constantName,
      propertyName: names(options.name).propertyName,
      standalone: options.standalone,
    }
  );

  // The applicationGenerator's post-run callback runs "npm install" in the project
  // root (installPackagesTask) and would fail with ERESOLVE: the app pins
  // @nx/*@22.7.1 (whose peer range caps @angular-devkit/* and @schematics/angular at
  // < 22) together with @angular-devkit/*@22, @angular/build@^22 and typescript@~6.0,
  // so a strict npm peer re-resolution of that tree is infeasible without a
  // coordinated toolchain bump. The generated app therefore carries a .npmrc that
  // accepts the (intentionally) mismatched optional peers. This is written directly
  // with tree.write (rather than as a files/.npmrc template) because npm strips
  // .npmrc from published packages, so a template never ships in the generator
  // tarball and generateFiles would never emit it.
  tree.write(
    '.npmrc',
    [
      '# Accept the intentionally mismatched optional peers of the pinned toolchain:',
      '# @nx/*@22.7.1 peers cap @angular-devkit/* and @schematics/angular at < 22 while',
      '# the app pins @angular-devkit/*@22, @angular/build@^22 and typescript@~6.0.',
      'legacy-peer-deps=true',
      '',
    ].join('\n')
  );

  if (!options.standalone) {
    tree.delete(`${directory}/src/app/app.module.ts`);
    tree.delete(`${directory}/src/app/app.component.html`);
    tree.delete(`${directory}/src/app/app.component.scss`);
    tree.delete(`${directory}/src/app/app.component.spec.ts`);
    tree.delete(`${directory}/src/app/app.component.ts`);
  }

  const generatorProcessor = new GeneratorProcessor();
  generatorProcessor.addStep(new GeneralOpenAPIStep());

  generatorProcessor.run(tree, options, spinner);

  addBaseToPackageJson(tree, options);
  addScriptsToPackageJson(tree, options);
  addExtensionsToPackageJson(tree);
  configureQualityChecks(tree, 'angular');
  configurePreCommit(
    tree,
    joinPathFragments(__dirname, '../pre-commit-validation/files-upstream')
  );

  const oneCXLibVersion = '^9.2.0';
  const angularVersion = '^22.2.3';

  addDependenciesToPackageJson(
    tree,
    {
      '@onecx/accelerator': oneCXLibVersion,
      '@onecx/angular-accelerator': oneCXLibVersion,
      '@onecx/angular-auth': oneCXLibVersion,
      '@onecx/angular-remote-components': oneCXLibVersion,
      '@onecx/angular-webcomponents': oneCXLibVersion,
      '@onecx/angular-utils': oneCXLibVersion,
      ...(options.standalone ? { '@onecx/angular-standalone-shell': oneCXLibVersion } : {}),
      '@onecx/integration-interface': oneCXLibVersion,
      '@onecx/angular-integration-interface': oneCXLibVersion,
      '@onecx/ngrx-accelerator': oneCXLibVersion,
      "@onecx/ngrx-integration-interface": oneCXLibVersion,
      '@ngx-translate/core': '^17.0.0',
      '@ngx-translate/http-loader': '^17.0.0',
      "@module-federation/enhanced": "^2.9.2",
      '@ngneat/until-destroy': '^10.0.0',
      'ngrx-store-localstorage': '^20.1.0',
      '@ngrx/component': '^22.0.0',
      '@ngrx/effects': '^22.0.0',
      '@ngrx/operators': '^22.0.0',
      '@ngrx/router-store': '^22.0.0',
      '@ngrx/store': '^22.0.0',
      '@ngrx/store-devtools': '^22.0.0',
      '@webcomponents/webcomponentsjs': '^2.8.0',
      'zone.js': '~0.16.0',
      '@angular/animations': angularVersion,
      '@angular/cdk': angularVersion,
      '@angular/common': angularVersion,
      '@angular/compiler': angularVersion,
      '@angular/core': angularVersion,
      '@angular/elements': angularVersion,
      '@angular/forms': angularVersion,
      '@angular/platform-browser': angularVersion,
      '@angular/platform-browser-dynamic': angularVersion,
      '@angular/router': angularVersion,
      '@openng/optimus-ui': '^2.0.2',
      '@openng/icons': '^1.0.0',
      '@openng/optimus-ui-themes': '^2.0.2',
      '@openng/optimus-ui-locale': '^2.0.2',
      '@openng/optimus-ui-tailwindcss': '^2.0.2',
      'tailwindcss': '^4.1.0',
      '@tailwindcss/postcss': '^4.1.0',
      // MergeGlobalCssPlugin (wired into rspack.config.js) resolves webpack-sources
      // lazily at apply time; rspack does not expose it as a public subpath, so the
      // generated app must install it explicitly.
      'webpack-sources': '^3.2.3',
      '@protobi/exceljs': '^4.4.0-protobi.9',
      'chart.js': '^4.4.3',
      'd3-scale-chromatic': '^3.1.0',
      ngxtension: '^7.1.0',
      'ts-semaphore': '^1.0.0',
    },
    {
      "@onecx/build-utils": oneCXLibVersion,
      '@onecx/angular-testing': oneCXLibVersion,
      '@nx/angular': '22.7.1',
      '@nx/devkit': '22.7.1',
      '@nx/jest': '22.7.1',
      '@nx/js': '22.7.1',
      '@nx/web': '22.7.1',
      '@nx/workspace': '22.7.1',
      '@nx/plugin': '22.7.1',
      '@nx/module-federation': '22.7.1',
      '@nx/rspack': '22.7.1',
      '@nx/angular-rspack': '22.7.1',
      '@rspack/core': '1.6.8',
      '@openapitools/openapi-generator-cli': '^2.16.3',
      'ngx-translate-testing': '^7.0.0',
      '@schematics/angular': `~${angularVersion.substring(1)}`,
      '@swc-node/register': '~1.11.1',
      '@swc/core': '~1.15.8',
      '@angular/build': angularVersion,
      // Required by the Angular i18n extraction builder. Pinned to the Angular version
      // like the other @angular/* packages.
      '@angular/localize': angularVersion,
      '@angular-devkit/core': angularVersion,
      '@angular-devkit/schematics': angularVersion,
      '@angular-devkit/build-angular': angularVersion.substring(1),
      '@angular/cli': angularVersion,
      '@angular/compiler-cli': angularVersion,
      '@angular/language-service': angularVersion,
      'angular-eslint': '22.6.0',
      '@angular-eslint/builder': '22.6.0',
      '@angular-eslint/eslint-plugin': '22.6.0',
      '@angular-eslint/eslint-plugin-template': '22.6.0',
      '@angular-eslint/schematics': '22.6.0',
      '@angular-eslint/template-parser': '22.6.0',
      '@eslint/js': '^9.8.0',
      '@nx/eslint': '22.7.1',
      '@nx/eslint-plugin': '22.7.1',
      eslint: '^9.28.0',
      'eslint-config-prettier': '^10.0.0',
      'eslint-plugin-import': '2.31.0',
      'eslint-plugin-prettier': '^5.2.1',
      jest: '^30.0.0',
      'jest-environment-jsdom': '^30.0.0',
      'jest-preset-angular': '^16.1.4',
      'jest-sonar': '^0.2.16',
      'jest-sonar-reporter': '^2.0.0',
      nx: '22.7.1',
      prettier: '^3.5.3',
      'sonar-scanner': '^3.1.0',
      typescript: '~6.0.2',
      'typescript-eslint': '^8.33.1',
      '@typescript-eslint/utils': '^8.33.1',
    }
  );

  adaptTsConfig(tree, options);
  adaptProjectConfiguration(tree, options);
  adaptJestConfig(tree);
  adaptAngularPrefixConfig(tree);

  await formatFiles(tree);

  spinner.succeed();

  return async () => {
    await applicationGeneratorCallback();
    let cmd = 'rm -rf .vscode ';
    log(cmd);
    execSync(cmd, { cwd: tree.root, stdio: 'inherit' });

    // Replace the generated solution for gitignore and jest testing,
    // because they do not fit the needs of the generated application and
    // would require manual adjustments after generation otherwise.
    cmd = 'mv -f .gitignore.org .gitignore';
    log(cmd);
    execSync(cmd, { cwd: tree.root, stdio: 'inherit' });
    cmd = 'rm -f jest.config.ts jest.config.d.ts jest.config.js.map';
    log(cmd);
    execSync(cmd, { cwd: tree.root, stdio: 'inherit' });
    cmd = 'mv -f jest.config.ts.org jest.config.ts';
    log(cmd);
    execSync(cmd, { cwd: tree.root, stdio: 'inherit' });
    cmd = 'npm run apigen ';
    log(cmd);
    execSync(cmd, { cwd: tree.root, stdio: 'inherit' });

    cmd = 'npm run format';
    log(cmd);
    execSync(cmd, { cwd: tree.root, stdio: 'inherit' });
  };
}

function addBaseToPackageJson(tree: Tree, options: AngularGeneratorSchema) {
  updateJson(tree, 'package.json', (pkgJson) => {
    pkgJson.name = applicationNames(options).applicationName;
    pkgJson.private = true;
    pkgJson.license = 'Apache-2.0';
    return pkgJson;
  });
}

function addExtensionsToPackageJson(tree: Tree) {
  updateJson(tree, 'package.json', (pkgJson) => {
    pkgJson.jestSonar = {
      reportPath: 'reports',
    };
    return pkgJson;
  });
}

function addScriptsToPackageJson(tree: Tree, options: AngularGeneratorSchema) {
  const { applicationName } = applicationNames(options);
  updateJson(tree, 'package.json', (pkgJson) => {
    pkgJson.scripts = pkgJson.scripts ?? {};
    pkgJson.scripts[
      'apigen'
    ] = `openapi-generator-cli generate -i src/assets/api/openapi-bff.yaml -c apigen.yaml -o src/app/shared/generated -g typescript-angular --type-mappings AnyType=object`;
    pkgJson.scripts['start'] = 'nx serve --host 0.0.0.0';
    pkgJson.scripts['build'] = `nx build && cp dist/${applicationName}/styles.*.css dist/${applicationName}/styles.css`;
    pkgJson.scripts[
      'postbuild'
    ] = `mv "$(find dist/${applicationName} -maxdepth 1 -type f -name 'styles.*.css' | head -n 1)" dist/${applicationName}/styles.css`;
    pkgJson.scripts['clean'] =
      'npm cache clean --force && npx clear-npx-cache && rm -rf *.log dist reports .nx .angular .eslintcache ./node_modules/.cache/prettier/.prettier-cache';
    pkgJson.scripts['format'] = 'prettier --write .';
    pkgJson.scripts['lint'] = 'nx lint';
    pkgJson.scripts['lint:fix'] = 'nx lint --fix';
    pkgJson.scripts['sonar:scan'] = 'sonar-scanner';
    pkgJson.scripts['test'] = 'nx test';
    pkgJson.scripts['test:ci'] =
      'nx test --watch=false --coverage';
    return pkgJson;
  });
}

function adaptTsConfig(tree: Tree, options: AngularGeneratorSchema) {
  const { remoteModuleFileName } = applicationNames(options);
  const filePath = 'tsconfig.app.json';
  const find = ['"files": [', '"compilerOptions": {'];
  const replaceWith = [
    `"files": [
    "src/app/${remoteModuleFileName}.remote.module.ts",
    "src/polyfills.ts",
  `,
    `"compilerOptions": {
    "useDefineForClassFields": false,
  `,
  ];

  safeReplace(
    'Adapt files and compilerOptions Typescript config',
    filePath,
    find,
    replaceWith,
    tree
  );

  safeReplace(
    'Set moduleResolution to bundler in base tsconfig',
    'tsconfig.json',
    ['"moduleResolution": "node"'],
    ['"moduleResolution": "bundler"'],
    tree
  );

  // The application template pins typescript@~6.0.x, where `baseUrl` is a deprecated
  // compiler option that hard-fails with TS5101 unless the deprecation is explicitly
  // ignored. `ignoreDeprecations` is only valid on TS >= 5.0, so it is safe for every
  // version this generator targets. Placing it in the base tsconfig covers the
  // application, spec (jest) and the module-federation DTS tsconfigs, which all
  // extend it.
  safeReplace(
    'Ignore TS6 deprecations in base tsconfig',
    'tsconfig.json',
    ['"baseUrl": "."'],
    ['"baseUrl": ".",\n    "ignoreDeprecations": "6.0"'],
    tree
  );
}

function adaptProjectConfiguration(
  tree: Tree,
  options: AngularGeneratorSchema
) {
  const { applicationName } = applicationNames(options);
  const config = readProjectConfiguration(tree, applicationName);
  const fileName = names(applicationName).fileName;
  const outputPath = `dist/${fileName}`;

  config.targets['build'].executor = '@nx/rspack:rspack';
  // The @nx/rspack executor takes the whole build configuration from rspack.config.js
  // (root index/browser entry, polyfills, assets, the styles/tailwind CSS bundles, the
  // MF + merge-global-css plugins). The options below only tell the executor where the
  // config lives and where the build output lands. The options are replaced, not merged:
  // the @nx/rspack:rspack schema rejects webpack-era keys like "polyfills", "styles" or
  // "scripts" that the application generator left in the build target.
  config.targets['build'].options = {
    outputPath,
    index: 'src/index.html',
    tsConfig: 'tsconfig.app.json',
    rspackConfig: 'rspack.config.js',
  };
  config.targets['build'].configurations = {
    ...(config.targets['build'].configurations ?? {}),
    development: {
      ...(config.targets['build'].configurations.development ?? {}),
      mode: 'development',
    },
    production: {
      ...(config.targets['build'].configurations.production ?? {}),
      mode: 'production',
    },
  };

  config.targets['serve'].executor = '@nx/rspack:dev-server';
  config.targets['serve'].options = {
    ...(config.targets['serve'].options ?? {}),
    buildTarget: `${applicationName}:build`,
    host: '0.0.0.0',
    publicHost: 'http://localhost:4200',
    proxyConfig: 'proxy.conf.js',
  };

  // The i18n extraction runs through a full application build (not the Rspack build,
  // which only tree-shakes the remote entry). Angular 22 deprecated the webpack-based
  // @angular-devkit/build-angular builders, and that webpack builder is strict about the
  // type-only "@angular/core" / "@angular/common/http" imports (ModuleWithProviders,
  // HttpEvent) the OpenAPI codegen emits — those symbols exist only in the .d.ts types on
  // Angular 22, not in the runtime bundle, so webpack's "export not found" check fails the
  // build. The esbuild-based @angular/build:application strips type-only imports the way
  // the main Rspack build already does, so extract-i18n succeeds.
  config.targets['build-i18n'] = {
    executor: '@angular/build:application',
    options: {
      outputPath: `dist/${fileName}-i18n`,
      index: './src/index.html',
      browser: './src/main.ts',
      polyfills: ['./src/polyfills.ts'],
      tsConfig: './tsconfig.app.json',
      inlineStyleLanguage: 'scss',
      assets: [
        'src/favicon.ico',
        'src/assets',
        {
          glob: '**/*',
          input: './node_modules/@onecx/angular-accelerator/assets/',
          output: '/onecx-angular-accelerator/assets/',
        },
        {
          glob: '**/*',
          input: './node_modules/@onecx/angular-utils/assets/',
          output: '/onecx-angular-utils/assets/',
        },
      ],
      styles: [
        { input: 'src/styles.scss', bundleName: 'styles', inject: true },
      ],
      scripts: [
        'node_modules/@webcomponents/webcomponentsjs/webcomponents-bundle.js',
      ],
    },
  };
  config.targets['extract-i18n'].executor = '@angular/build:extract-i18n';
  config.targets['extract-i18n'].options = {
    buildTarget: `${applicationName}:build-i18n`,
  };
  updateProjectConfiguration(tree, applicationName, config);
}

function adaptJestConfig(tree: Tree) {
  const filePath = 'jest.config.ts';
  safeReplace(
    'Adapt transformIgnorePatterns in Jest Config',
    filePath,
    /transformIgnorePatterns: .+?,/,
    `transformIgnorePatterns: ['node_modules/(?!@ngrx|(?!deck.gl)|d3-scale|(?!.*\\.mjs$))'],
    moduleNameMapper: {
  },`,
    tree
  );
}

function adaptAngularPrefixConfig(tree: Tree) {
  if (tree.exists('.eslintrc.json')) {
    updateJson(tree, '.eslintrc.json', (json) => {
      const override = json['overrides'].find(
        (o) => !!o.rules['@angular-eslint/directive-selector']
      );
      override.rules['@angular-eslint/directive-selector'][1].prefix = 'app';
      override.rules['@angular-eslint/component-selector'][1].prefix = 'app';
      return json;
    });
  }
  updateJson(tree, 'project.json', (json) => {
    json.prefix = 'app';
    json.targets.test.options.coverage = true;
    return json;
  });
}

export default angularGenerator;
