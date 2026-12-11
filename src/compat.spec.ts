import { assert, describe, it } from 'vitest';
import { create, parse } from './index.js';

const samples = [
  '中文报表.pdf',
  '季度汇总 2026.xlsx',
  '客户名单（最终版）.csv',
  '销售数据_第一季度.xlsx',
  '项目计划-修订3.docx',
  '会议纪要（2026-12-12）.pdf',
  '合同附件 第1号.pdf',
  '发票明细汇总.xlsx',
  '人事档案-张伟.pdf',
  '运营周报.pptx',
  'café résumé.pdf'.normalize('NFC'),
  'café résumé.pdf'.normalize('NFD'),
  'naïve façade.pdf',
  'Ångström notes.txt',
  'München Bericht.docx',
  'São Paulo.csv',
  'планы.pdf',
  'отчёт за год.docx',
  'договор №12.pdf',
  'こんにちは.txt',
  '四半期報告書.pdf',
  '한국어 보고서.pdf',
  'العربية.pdf',
  'עברית.pdf',
  'emoji 😀🚀.png',
  'emoji 👨‍👩‍👧‍👦.jpg',
  'emoji 🇨🇳.txt',
  'مرحبا 2026.pdf',
  'Ωμέγα.pdf',
  '€ rates.pdf',
  '£ and € rates.pdf',
  'the "plans".pdf',
  "O'Brien;report.pdf",
  '100% read? #1.pdf',
  'the%20plans.pdf',
  'a+b & c=d.txt',
  'tab\tname.txt',
  'at@home.pdf',
  'semi;colon.txt',
  'comma,separated.csv',
];

function legacyName(header: string): string {
  const marker = '; filename=';
  const start = header.indexOf(marker) + marker.length;
  const extended = header.indexOf('; filename*=', start);
  let value = header.slice(start, extended === -1 ? header.length : extended);

  if (value.startsWith('"')) {
    value = value.slice(1, -1).replace(/\\([\\"])/g, '$1');
  }

  return value;
}

describe('browser compatibility', function () {
  it('should round-trip all sample names byte-for-byte', function () {
    for (const name of samples) {
      assert.strictEqual(parse(create(name)).parameters.filename, name);
    }
  });

  it('should provide a decodable legacy fallback without question marks', function () {
    for (const name of samples) {
      const fallback = legacyName(create(name));
      assert.strictEqual(fallback.includes('?'), false, name);
      assert.strictEqual(decodeURIComponent(fallback), name);
    }
  });

  it('should keep visually identical composition forms distinct', function () {
    const nfc = 'café.pdf'.normalize('NFC');
    const nfd = 'café.pdf'.normalize('NFD');
    const nfcHeader = create(nfc);
    const nfdHeader = create(nfd);

    assert.notStrictEqual(nfcHeader, nfdHeader);
    assert.strictEqual(parse(nfcHeader).parameters.filename, nfc);
    assert.strictEqual(parse(nfdHeader).parameters.filename, nfd);
  });

  it('should avoid raw quotes and semicolons in the legacy parameter', function () {
    for (const name of [
      'the "plans".pdf',
      "O'Brien;report.pdf",
      '100% read? #1.pdf',
    ]) {
      const fallback = legacyName(create(name));
      assert.strictEqual(/["'?;]/.test(fallback), false, name);
      assert.strictEqual(parse(create(name)).parameters.filename, name);
    }
  });

  it('should cap every header at 1024 bytes', function () {
    for (let index = 0; index < 200; index++) {
      const name = '中'.repeat(120) + index + '.pdf';
      const header = create(name);
      assert.ok(header.length + 23 <= 1024, String(index));
      assert.ok(parse(header).parameters.filename!.length > 0);
    }
  });

  it('should support a custom header length limit', function () {
    const header = create('中'.repeat(120), { maxLength: 256 });
    assert.ok(header.length + 23 <= 256);
    assert.ok(parse(header).parameters.filename!.length > 0);
  });

  it('should drop only the fallback when the extended value still fits', function () {
    const name = '中'.repeat(60);
    const header = create(name);
    assert.ok(header.length <= 1024);
    assert.ok(header.startsWith('attachment; filename*='));
    assert.strictEqual(parse(header).parameters.filename, name);
  });

  it('should fall back to the type when no filename fits', function () {
    assert.strictEqual(
      create('a'.repeat(2000), { maxLength: 10 }),
      'attachment',
    );
    assert.strictEqual(create(), 'attachment');
  });

  it('should cap long token filenames', function () {
    const header = create('a'.repeat(2000));
    assert.ok(header.length <= 1024);
    assert.ok(header.includes('; filename*='));
    assert.ok(parse(header).parameters.filename!.length > 0);
  });

  it('should cap long quoted filenames', function () {
    const header = create('a'.repeat(1100) + ' tail.pdf');
    assert.ok(header.length <= 1024);
    assert.ok(header.includes('; filename*='));
    assert.ok(parse(header).parameters.filename!.length > 0);
  });

  it('should truncate multi-byte and escaped values at valid boundaries', function () {
    const latin = create('é'.repeat(600));
    assert.ok(latin.length <= 1024);
    assert.ok(parse(latin).parameters.filename!.length > 0);

    const escaped = create('a '.repeat(600));
    assert.ok(escaped.length <= 1024);
    assert.ok(parse(escaped).parameters.filename!.length > 0);
  });

  it('should replace unpaired surrogates instead of throwing', function () {
    const header = create('\ud800.pdf');
    assert.ok(header.includes('filename*='));
    assert.strictEqual(parse(header).parameters.filename, '\ufffd.pdf');
  });
});
