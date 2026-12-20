const gulp = require('gulp');
const zip = require('gulp-zip');
const path = require('path');

const distPath = path.join(__dirname, 'dist');
const buildPath = path.join(__dirname, 'build');
const nodesPath = path.join(__dirname, 'nodes');

function copyNodes() {
  // Copy compiled node from build/ to dist/
  return gulp
    .src(buildPath + '/nodes/VideoMaker/**/*')
    .pipe(gulp.dest(distPath + '/nodes/VideoMaker'));
}

function copyIcons() {
  // Copy SVG icons and JSON from nodes/ to dist/ (tsc doesn't copy non-.ts files)
  return gulp
    .src([nodesPath + '/**/*.svg', nodesPath + '/**/*.json'])
    .pipe(gulp.dest(distPath + '/nodes'));
}

function copyPackage() {
  // Copy package files to dist/
  return gulp.src(['package.json', 'README.md', 'LICENSE', 'index.js']).pipe(gulp.dest(distPath));
}

function copyLocaleFiles() {
  return gulp.src('locales/**/*').pipe(gulp.dest(distPath + '/locales'));
}

function copyNodeTranslations() {
  // Copy the n8n node translation files next to the compiled node (local dev).
  return gulp.src('nodes/**/translations/**/*').pipe(gulp.dest(distPath + '/nodes'));
}

function copyEnTranslations() {
  return gulp
    .src('nodes/VideoMaker/translations/en/videoMaker.json')
    .pipe(gulp.dest(path.join(distPath, 'translations', 'en', 'nodes')));
}

function copyViTranslations() {
  return gulp
    .src('nodes/VideoMaker/translations/vi/videoMaker.json')
    .pipe(gulp.dest(path.join(distPath, 'translations', 'vi', 'nodes')));
}

function copyWorkflowTemplates() {
  return gulp.src('workflows/**/*').pipe(gulp.dest(distPath + '/workflows'));
}

function copyLocales() {
  // Kept for ad-hoc packaging; the build tasks above are authoritative.
  return gulp.parallel(copyLocaleFiles, copyNodeTranslations, copyWorkflowTemplates);
}

function createZip() {
  return gulp
    .src(distPath + '/**/*')
    .pipe(zip('n8n-nodes-video-maker.zip'))
    .pipe(gulp.dest(__dirname));
}

const build = gulp.series(
  gulp.parallel(copyNodes, copyIcons, copyPackage),
  copyLocaleFiles,
  copyNodeTranslations,
  copyEnTranslations,
  copyViTranslations,
  copyWorkflowTemplates,
  createZip
);

exports.default = build;
exports.build = build;
