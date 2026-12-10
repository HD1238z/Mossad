import { useRef, useState } from 'react';
import { Download, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import type { LessonMindMap, VisualDiagram } from '../types';

const BRANCH_PALETTES = [
  { stroke: '#4b3fe0', fill: '#eef0ff', text: '#1b1840', accent: '#4b3fe0' },
  { stroke: '#0284c7', fill: '#e0f2fe', text: '#0c4a6e', accent: '#0284c7' },
  { stroke: '#059669', fill: '#d1fae5', text: '#064e3b', accent: '#059669' },
  { stroke: '#d97706', fill: '#fef3c7', text: '#78350f', accent: '#d97706' },
  { stroke: '#c23a5a', fill: '#ffe4e6', text: '#881337', accent: '#c23a5a' },
  { stroke: '#7c3aed', fill: '#ede9fe', text: '#4c1d95', accent: '#7c3aed' },
];

function wrapArabicLines(text: string, maxCharsPerLine: number): string[] {
  const cleaned = (text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return [''];
  const words = cleaned.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxCharsPerLine) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

function downloadSvgAsPng(svgEl: SVGSVGElement | null, filename: string): void {
  if (!svgEl) return;
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  const viewBox = svgEl.getAttribute('viewBox')?.split(' ').map(Number) ?? [0, 0, 1000, 620];
  const width = viewBox[2] || 1000;
  const height = viewBox[3] || 620;

  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));

  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(clone);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  const img = new Image();
  img.onload = () => {
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, width, height);
      const pngUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `${filename}.png`;
      link.href = pngUrl;
      link.click();
    }
    URL.revokeObjectURL(url);
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

interface MindMapCanvasProps {
  mindMap: LessonMindMap;
  lessonTitle: string;
  onSelectBranch?: (index: number) => void;
}

export function MindMapCanvas({
  mindMap,
  lessonTitle,
  onSelectBranch,
}: MindMapCanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [zoom, setZoom] = useState(1);
  const [selectedBranchIdx, setSelectedBranchIdx] = useState<number | null>(null);

  const branches = mindMap.branches.slice(0, 8);
  const rightCount = Math.ceil(branches.length / 2);
  const rightBranches = branches.slice(0, rightCount);
  const leftBranches = branches.slice(rightCount);

  const maxSide = Math.max(rightBranches.length, leftBranches.length, 1);
  const rowHeight = 148;
  const svgHeight = Math.max(420, maxSide * rowHeight + 80);
  const svgWidth = 1040;
  const centerX = svgWidth / 2;
  const centerY = svgHeight / 2;

  const centerLines = wrapArabicLines(mindMap.center || lessonTitle, 18);
  const centerBoxW = 210;
  const centerBoxH = Math.max(66, centerLines.length * 24 + 28);

  const renderSide = (
    sideBranches: typeof branches,
    side: 'right' | 'left',
    indexOffset: number,
  ) => {
    const count = sideBranches.length;
    if (count === 0) return null;

    const totalSpan = (count - 1) * rowHeight;
    const startY = centerY - totalSpan / 2;
    const branchX = side === 'right' ? centerX + 215 : centerX - 215;
    const subX = side === 'right' ? centerX + 415 : centerX - 415;

    return sideBranches.map((branch, localIdx) => {
      const globalIdx = indexOffset + localIdx;
      const palette = BRANCH_PALETTES[globalIdx % BRANCH_PALETTES.length];
      const by = startY + localIdx * rowHeight;
      const isActive = selectedBranchIdx === globalIdx;

      const startAnchorX = side === 'right' ? centerX + centerBoxW / 2 : centerX - centerBoxW / 2;
      const endAnchorX = side === 'right' ? branchX - 96 : branchX + 96;
      const ctrl1X = (startAnchorX + endAnchorX) / 2;

      const branchLines = wrapArabicLines(branch.title, 18);
      const branchBoxW = 192;
      const branchBoxH = Math.max(54, branchLines.length * 20 + 22);

      const subnodes = (branch.subnodes || []).slice(0, 3);
      const subSpan = (subnodes.length - 1) * 40;
      const subStartY = by - subSpan / 2;

      return (
        <g
          key={globalIdx}
          className="cursor-pointer"
          onClick={() => {
            setSelectedBranchIdx(globalIdx);
            onSelectBranch?.(globalIdx);
          }}
        >
          <path
            d={`M ${startAnchorX} ${centerY} C ${ctrl1X} ${centerY}, ${ctrl1X} ${by}, ${endAnchorX} ${by}`}
            fill="none"
            stroke={palette.stroke}
            strokeWidth={isActive ? 3.5 : 2.2}
            strokeOpacity={0.85}
          />

          <rect
            x={branchX - branchBoxW / 2}
            y={by - branchBoxH / 2}
            width={branchBoxW}
            height={branchBoxH}
            rx={12}
            fill={palette.fill}
            stroke={palette.stroke}
            strokeWidth={isActive ? 2.5 : 1.5}
          />

          <text
            x={branchX}
            y={by - ((branchLines.length - 1) * 19) / 2 + 5}
            textAnchor="middle"
            direction="rtl"
            fill={palette.text}
            fontSize="13.5"
            fontWeight="700"
            fontFamily="IBM Plex Sans Arabic, Tahoma, sans-serif"
          >
            {branchLines.map((line, li) => (
              <tspan key={li} x={branchX} dy={li === 0 ? 0 : 19}>
                {line}
              </tspan>
            ))}
          </text>

          {subnodes.map((sub, sIdx) => {
            const sy = subStartY + sIdx * 40;
            const bEdgeX = side === 'right' ? branchX + branchBoxW / 2 : branchX - branchBoxW / 2;
            const sEdgeX = side === 'right' ? subX - 88 : subX + 88;
            const sCtrlX = (bEdgeX + sEdgeX) / 2;
            const subLines = wrapArabicLines(sub, 20);
            const subBoxW = 176;
            const subBoxH = Math.max(32, subLines.length * 16 + 12);

            return (
              <g key={sIdx}>
                <path
                  d={`M ${bEdgeX} ${by} C ${sCtrlX} ${by}, ${sCtrlX} ${sy}, ${sEdgeX} ${sy}`}
                  fill="none"
                  stroke={palette.stroke}
                  strokeWidth={1.4}
                  strokeOpacity={0.6}
                  strokeDasharray="3 2"
                />
                <rect
                  x={subX - subBoxW / 2}
                  y={sy - subBoxH / 2}
                  width={subBoxW}
                  height={subBoxH}
                  rx={8}
                  fill="#ffffff"
                  stroke={palette.stroke}
                  strokeOpacity={0.5}
                  strokeWidth={1}
                />
                <text
                  x={subX}
                  y={sy - ((subLines.length - 1) * 15) / 2 + 4}
                  textAnchor="middle"
                  direction="rtl"
                  fill="#1b1840"
                  fontSize="11.5"
                  fontWeight="500"
                  fontFamily="IBM Plex Sans Arabic, Tahoma, sans-serif"
                >
                  {subLines.map((sl, sli) => (
                    <tspan key={sli} x={subX} dy={sli === 0 ? 0 : 15}>
                      {sl}
                    </tspan>
                  ))}
                </text>
              </g>
            );
          })}
        </g>
      );
    });
  };

  return (
    <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-base font-bold text-[#1b1840] dark:text-[#ecebff]">
            الخريطة الذهنية للدرس
          </h4>
          <p className="text-xs text-[#625f8c] dark:text-[#a3a0cf]">
            اضغط على أي فرع في الخريطة علشان تروح لمفتاح الحل بتاعه، أو احفظها كصورة للمراجعة.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.15).toFixed(2)))}
            aria-label="تصغير الخريطة"
            className="min-h-[36px] min-w-[36px] p-2 rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] text-[#1b1840] dark:text-[#ecebff] hover:bg-[#f4f3fb] dark:hover:bg-[#110f2a] cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            aria-label="إعادة ضبط التكبير"
            className="min-h-[36px] min-w-[36px] p-2 rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] text-[#1b1840] dark:text-[#ecebff] hover:bg-[#f4f3fb] dark:hover:bg-[#110f2a] cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.5, +(z + 0.15).toFixed(2)))}
            aria-label="تكبير الخريطة"
            className="min-h-[36px] min-w-[36px] p-2 rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] text-[#1b1840] dark:text-[#ecebff] hover:bg-[#f4f3fb] dark:hover:bg-[#110f2a] cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() =>
              downloadSvgAsPng(svgRef.current, `خريطة-${lessonTitle || 'الدرس'}`)
            }
            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#4b3fe0] dark:border-[#8c82ff] text-[#4b3fe0] dark:text-[#8c82ff] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#4b3fe0]/5 dark:hover:bg-[#8c82ff]/10 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>حفظ الخريطة</span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#faf9fe]">
        <div
          style={{
            width: `${Math.round(zoom * 100)}%`,
            minWidth: '680px',
            transition: 'width 150ms ease',
          }}
        >
          <svg
            ref={svgRef}
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full h-auto block"
            role="img"
            aria-label={`خريطة ذهنية لدرس ${lessonTitle}`}
            direction="rtl"
            lang="ar"
          >
            <defs>
              <pattern
                id="mindmap-dots"
                width="24"
                height="24"
                patternUnits="userSpaceOnUse"
              >
                <circle cx="2" cy="2" r="1" fill="#dcd9f2" />
              </pattern>
            </defs>
            <rect width={svgWidth} height={svgHeight} fill="url(#mindmap-dots)" />

            {renderSide(rightBranches, 'right', 0)}
            {renderSide(leftBranches, 'left', rightCount)}

            <rect
              x={centerX - centerBoxW / 2}
              y={centerY - centerBoxH / 2}
              width={centerBoxW}
              height={centerBoxH}
              rx={16}
              fill="#4b3fe0"
              stroke="#2a6df4"
              strokeWidth={2}
            />
            <text
              x={centerX}
              y={centerY - ((centerLines.length - 1) * 22) / 2 + 6}
              textAnchor="middle"
              direction="rtl"
              fill="#ffffff"
              fontSize="16"
              fontWeight="700"
              fontFamily="IBM Plex Sans Arabic, Tahoma, sans-serif"
            >
              {centerLines.map((line, idx) => (
                <tspan key={idx} x={centerX} dy={idx === 0 ? 0 : 22}>
                  {line}
                </tspan>
              ))}
            </text>
          </svg>
        </div>
      </div>
    </div>
  );
}

interface VisualDiagramCardProps {
  diagram: VisualDiagram;
  index: number;
}

export function VisualDiagramCard({ diagram, index }: VisualDiagramCardProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const nodes = (diagram.nodes || []).slice(0, 5);
  const width = 760;
  const height = diagram.kind === 'cycle' ? 360 : 260;

  const renderDiagramContent = () => {
    if (nodes.length === 0) return null;

    if (diagram.kind === 'comparison') {
      const pair = nodes.slice(0, 2);
      const colW = 310;
      const colH = 175;
      const xs = [435, 15];
      return (
        <g>
          <line
            x1={width / 2}
            y1={36}
            x2={width / 2}
            y2={height - 24}
            stroke="#dcd9f2"
            strokeWidth={2}
            strokeDasharray="5 4"
          />
          <circle cx={width / 2} cy={height / 2} r={20} fill="#4b3fe0" />
          <text
            x={width / 2}
            y={height / 2 + 5}
            textAnchor="middle"
            fill="#ffffff"
            fontSize="12"
            fontWeight="700"
            fontFamily="IBM Plex Sans Arabic, Tahoma, sans-serif"
          >
            مقارنة
          </text>

          {pair.map((node, i) => {
            const p = BRANCH_PALETTES[i % BRANCH_PALETTES.length];
            const x = xs[i] ?? 20;
            const titleLines = wrapArabicLines(node.label, 22);
            const detailLines = wrapArabicLines(node.detail, 28);
            return (
              <g key={i}>
                <rect
                  x={x}
                  y={42}
                  width={colW}
                  height={colH}
                  rx={12}
                  fill={p.fill}
                  stroke={p.stroke}
                  strokeWidth={1.8}
                />
                <text
                  x={x + colW / 2}
                  y={76}
                  textAnchor="middle"
                  direction="rtl"
                  fill={p.text}
                  fontSize="15"
                  fontWeight="700"
                  fontFamily="IBM Plex Sans Arabic, Tahoma, sans-serif"
                >
                  {titleLines.map((l, li) => (
                    <tspan key={li} x={x + colW / 2} dy={li === 0 ? 0 : 20}>
                      {l}
                    </tspan>
                  ))}
                </text>
                <line
                  x1={x + 24}
                  y1={116}
                  x2={x + colW - 24}
                  y2={116}
                  stroke={p.stroke}
                  strokeOpacity={0.35}
                />
                <text
                  x={x + colW / 2}
                  y={142}
                  textAnchor="middle"
                  direction="rtl"
                  fill="#1b1840"
                  fontSize="12.5"
                  fontWeight="500"
                  fontFamily="IBM Plex Sans Arabic, Tahoma, sans-serif"
                >
                  {detailLines.map((l, li) => (
                    <tspan key={li} x={x + colW / 2} dy={li === 0 ? 0 : 18}>
                      {l}
                    </tspan>
                  ))}
                </text>
              </g>
            );
          })}
        </g>
      );
    }

    if (diagram.kind === 'cycle') {
      const cx = width / 2;
      const cy = height / 2;
      const radius = 122;
      return (
        <g>
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke="#4b3fe0"
            strokeOpacity={0.35}
            strokeWidth={2.5}
            strokeDasharray="6 5"
          />
          <circle cx={cx} cy={cy} r={46} fill="#eef0ff" stroke="#4b3fe0" strokeWidth={1.5} />
          <text
            x={cx}
            y={cy + 4}
            textAnchor="middle"
            direction="rtl"
            fill="#1b1840"
            fontSize="12.5"
            fontWeight="700"
            fontFamily="IBM Plex Sans Arabic, Tahoma, sans-serif"
          >
            دورة متصلة
          </text>

          {nodes.map((node, i) => {
            const angle = (-Math.PI / 2) + (i * 2 * Math.PI) / nodes.length;
            const nx = cx + Math.cos(angle) * radius;
            const ny = cy + Math.sin(angle) * radius;
            const p = BRANCH_PALETTES[i % BRANCH_PALETTES.length];
            const boxW = 166;
            const boxH = 68;
            const labelLines = wrapArabicLines(node.label, 16);
            const detailLines = wrapArabicLines(node.detail, 20);
            return (
              <g key={i}>
                <rect
                  x={nx - boxW / 2}
                  y={ny - boxH / 2}
                  width={boxW}
                  height={boxH}
                  rx={10}
                  fill={p.fill}
                  stroke={p.stroke}
                  strokeWidth={1.8}
                />
                <text
                  x={nx}
                  y={ny - 10}
                  textAnchor="middle"
                  direction="rtl"
                  fill={p.text}
                  fontSize="12.5"
                  fontWeight="700"
                  fontFamily="IBM Plex Sans Arabic, Tahoma, sans-serif"
                >
                  {labelLines[0]}
                </text>
                <text
                  x={nx}
                  y={ny + 10}
                  textAnchor="middle"
                  direction="rtl"
                  fill="#1b1840"
                  fontSize="11"
                  fontFamily="IBM Plex Sans Arabic, Tahoma, sans-serif"
                >
                  {detailLines[0]}
                </text>
              </g>
            );
          })}
        </g>
      );
    }

    // Default: 'flow' or 'relation' horizontal RTL pipeline
    const count = nodes.length;
    const gap = 22;
    const marginX = 24;
    const cardW = (width - marginX * 2 - gap * (count - 1)) / count;
    const cardH = 160;
    const cardY = 52;

    return (
      <g>
        {nodes.map((node, i) => {
          // Place RTL: index 0 on the right, last index on the left
          const x = width - marginX - (i + 1) * cardW - i * gap;
          const p = BRANCH_PALETTES[i % BRANCH_PALETTES.length];
          const labelLines = wrapArabicLines(node.label, Math.max(12, Math.floor(cardW / 10)));
          const detailLines = wrapArabicLines(node.detail, Math.max(14, Math.floor(cardW / 8.5)));

          return (
            <g key={i}>
              {i < count - 1 && (
                <g>
                  <line
                    x1={x}
                    y1={cardY + cardH / 2}
                    x2={x - gap + 4}
                    y2={cardY + cardH / 2}
                    stroke="#4b3fe0"
                    strokeWidth={2.2}
                  />
                  <polygon
                    points={`${x - gap + 2},${cardY + cardH / 2} ${x - gap + 10},${cardY + cardH / 2 - 5} ${x - gap + 10},${cardY + cardH / 2 + 5}`}
                    fill="#4b3fe0"
                  />
                </g>
              )}

              <rect
                x={x}
                y={cardY}
                width={cardW}
                height={cardH}
                rx={12}
                fill={p.fill}
                stroke={p.stroke}
                strokeWidth={1.6}
              />

              <circle cx={x + cardW / 2} cy={cardY + 22} r={12} fill={p.stroke} />
              <text
                x={x + cardW / 2}
                y={cardY + 26}
                textAnchor="middle"
                fill="#ffffff"
                fontSize="11.5"
                fontWeight="700"
                fontFamily="IBM Plex Mono, monospace"
              >
                {i + 1}
              </text>

              <text
                x={x + cardW / 2}
                y={cardY + 56}
                textAnchor="middle"
                direction="rtl"
                fill={p.text}
                fontSize="13.5"
                fontWeight="700"
                fontFamily="IBM Plex Sans Arabic, Tahoma, sans-serif"
              >
                {labelLines.map((l, li) => (
                  <tspan key={li} x={x + cardW / 2} dy={li === 0 ? 0 : 18}>
                    {l}
                  </tspan>
                ))}
              </text>

              <text
                x={x + cardW / 2}
                y={cardY + 106}
                textAnchor="middle"
                direction="rtl"
                fill="#1b1840"
                fontSize="11.5"
                fontFamily="IBM Plex Sans Arabic, Tahoma, sans-serif"
              >
                {detailLines.map((l, li) => (
                  <tspan key={li} x={x + cardW / 2} dy={li === 0 ? 0 : 16}>
                    {l}
                  </tspan>
                ))}
              </text>
            </g>
          );
        })}
      </g>
    );
  };

  return (
    <div className="bg-white dark:bg-[#1a1740] border border-[#dcd9f2] dark:border-[#2d2a5c] rounded-xl p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h5 className="text-sm sm:text-base font-bold text-[#1b1840] dark:text-[#ecebff] tabular-nums">
            رسم توضيحي {String(index + 1).padStart(2, '0')} · {diagram.title}
          </h5>
          {diagram.caption && (
            <p className="text-xs sm:text-sm text-[#625f8c] dark:text-[#a3a0cf]">
              {diagram.caption}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() =>
            downloadSvgAsPng(svgRef.current, `رسم-${diagram.title || index + 1}`)
          }
          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] text-[#4b3fe0] dark:text-[#8c82ff] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#f4f3fb] dark:hover:bg-[#110f2a] cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>حفظ الصورة</span>
        </button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-[#dcd9f2] dark:border-[#2d2a5c] bg-[#faf9fe]">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[540px] h-auto block"
          role="img"
          aria-label={diagram.title}
          direction="rtl"
          lang="ar"
        >
          <rect width={width} height={height} fill="#faf9fe" />
          {renderDiagramContent()}
        </svg>
      </div>
    </div>
  );
}
