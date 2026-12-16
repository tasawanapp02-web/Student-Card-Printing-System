import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Guardian,
  ImageAsset,
  ImageAssetReference,
  PaperSizePreset,
  PhotoHorizontalAlign,
  PhotoMarginsMm,
  PhotoPrintLayout,
  PhotoPrintPreset,
  PhotoPrintSettingsSnapshot,
  PhotoSizePreset,
  PhotoVerticalAlign,
  PrintPreviewPayload,
} from '../types';
import { storageService } from '../utils/storage';
import { formatFileSize } from '../utils/imageOptimizer';
import { openPrintPreviewInNewTab } from '../utils/printPreview';
import {
  DEFAULT_PHOTO_MARGINS_MM,
  PhotoPrintSheet,
  getPhotoPrintSheetMetrics,
  hasLinkedGuardianNames,
  paginatePhotoPrintAssets,
} from './PhotoPrintSheet';
import {
  Printer,
  Trash2,
  Search,
  Check,
  AlertTriangle,
  ShieldCheck,
  Image as ImageIcon,
  ZoomIn,
  ZoomOut,
  Columns3,
  Rows3,
  Upload,
  X,
  ExternalLink,
  CheckSquare,
  Square,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  Maximize2,
  Loader2,
  HardDrive,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Minus,
  Plus,
  Ruler,
  Lock,
  Unlock,
  Bookmark,
  Save,
  Star,
  RotateCcw,
  ArrowLeftRight,
  FileText,
} from 'lucide-react';

const DEFAULT_PHOTO_PRINT_SETTINGS: PhotoPrintSettingsSnapshot = {
  sizePreset: '1.5in',
  photoWidthCm: 3.0,
  photoHeightCm: 4.0,
  lockAspectRatio: true,
  layout: 'horizontal',
  paperSizePreset: 'a4',
  paperOrientation: 'landscape',
  paperWidthCm: 29.7,
  paperHeightCm: 21.0,
  horizontalAlign: 'center',
  verticalAlign: 'top',
  gapMm: 4,
  marginsMm: DEFAULT_PHOTO_MARGINS_MM,
  showCutLines: true,
  stripExtension: false,
  showGuardianName: true,
  fitMode: 'cover',
};

function round2(n: number): number {
  return Number(n.toFixed(2));
}

function resolveSnapshotPaperDimensionsCm(snapshot: PhotoPrintSettingsSnapshot): {
  preset: PaperSizePreset;
  widthCm: number;
  heightCm: number;
} {
  const preset: PaperSizePreset = snapshot.paperSizePreset === 'custom' ? 'custom' : 'a4';
  if (preset === 'a4') {
    return snapshot.paperOrientation === 'portrait'
      ? { preset: 'a4', widthCm: 21, heightCm: 29.7 }
      : { preset: 'a4', widthCm: 29.7, heightCm: 21 };
  }
  const fallbackW = snapshot.paperOrientation === 'portrait' ? 21 : 29.7;
  const fallbackH = snapshot.paperOrientation === 'portrait' ? 29.7 : 21;
  return {
    preset: 'custom',
    widthCm: round2(
      typeof snapshot.paperWidthCm === 'number' && Number.isFinite(snapshot.paperWidthCm)
        ? Math.max(3, Math.min(100, snapshot.paperWidthCm))
        : fallbackW
    ),
    heightCm: round2(
      typeof snapshot.paperHeightCm === 'number' && Number.isFinite(snapshot.paperHeightCm)
        ? Math.max(3, Math.min(100, snapshot.paperHeightCm))
        : fallbackH
    ),
  };
}

function arePhotoPrintSettingsEqual(
  a: PhotoPrintSettingsSnapshot,
  b: PhotoPrintSettingsSnapshot
): boolean {
  const paperA = resolveSnapshotPaperDimensionsCm(a);
  const paperB = resolveSnapshotPaperDimensionsCm(b);
  return (
    a.sizePreset === b.sizePreset &&
    round2(a.photoWidthCm) === round2(b.photoWidthCm) &&
    round2(a.photoHeightCm) === round2(b.photoHeightCm) &&
    Boolean(a.lockAspectRatio) === Boolean(b.lockAspectRatio) &&
    a.layout === b.layout &&
    paperA.preset === paperB.preset &&
    round2(paperA.widthCm) === round2(paperB.widthCm) &&
    round2(paperA.heightCm) === round2(paperB.heightCm) &&
    a.paperOrientation === b.paperOrientation &&
    a.horizontalAlign === b.horizontalAlign &&
    a.verticalAlign === b.verticalAlign &&
    round2(a.gapMm) === round2(b.gapMm) &&
    round2(a.marginsMm.top) === round2(b.marginsMm.top) &&
    round2(a.marginsMm.right) === round2(b.marginsMm.right) &&
    round2(a.marginsMm.bottom) === round2(b.marginsMm.bottom) &&
    round2(a.marginsMm.left) === round2(b.marginsMm.left) &&
    Boolean(a.showCutLines) === Boolean(b.showCutLines) &&
    Boolean(a.stripExtension) === Boolean(b.stripExtension) &&
    Boolean(a.showGuardianName) === Boolean(b.showGuardianName) &&
    a.fitMode === b.fitMode
  );
}

function buildSuggestedPresetName(snapshot: PhotoPrintSettingsSnapshot): string {
  const sizeLabel =
    snapshot.sizePreset === '1in'
      ? '1 นิ้ว'
      : snapshot.sizePreset === '1.5in'
        ? '1.5 นิ้ว'
        : snapshot.sizePreset === '2in'
          ? '2 นิ้ว'
          : 'กำหนดเอง';
  const layoutLabel = snapshot.layout === 'vertical' ? 'เรียงแนวตั้ง' : 'เรียงแนวนอน';
  const paper = resolveSnapshotPaperDimensionsCm(snapshot);
  const paperLabel =
    paper.preset === 'custom'
      ? `กระดาษ ${paper.widthCm}×${paper.heightCm} ซม.`
      : snapshot.paperOrientation === 'portrait'
        ? 'A4 ตั้ง'
        : 'A4 นอน';
  return `${sizeLabel} (${round2(snapshot.photoWidthCm)}×${round2(snapshot.photoHeightCm)} ซม.) • ${layoutLabel} • ${paperLabel}`;
}

const PHOTO_SIZE_PRESETS: Array<{
  key: Exclude<PhotoSizePreset, 'custom'>;
  label: string;
  widthCm: number;
  heightCm: number;
}> = [
  { key: '1in', label: '1 นิ้ว', widthCm: 2.5, heightCm: 3.0 },
  { key: '1.5in', label: '1.5 นิ้ว', widthCm: 3.0, heightCm: 4.0 },
  { key: '2in', label: '2 นิ้ว', widthCm: 4.0, heightCm: 5.0 },
];

interface GuardianPhotoPrintViewProps {
  onNotify: (msg: string, type?: 'success' | 'info' | 'error') => void;
}

const ITEMS_PER_PAGE = 12;

function formatBytesDetailed(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(3)} GiB`;
}

export const GuardianPhotoPrintView: React.FC<GuardianPhotoPrintViewProps> = ({
  onNotify,
}) => {
  const [assets, setAssets] = useState<ImageAsset[]>(() => storageService.getImageAssets());
  const [guardians, setGuardians] = useState<Guardian[]>(() => storageService.getGuardians());
  const [usageSummary, setUsageSummary] = useState(() =>
    storageService.getFirestoreUsageSummary()
  );

  // Filters & Pagination
  const [categoryFilter, setCategoryFilter] = useState<'guardian_photo' | 'all'>('guardian_photo');
  const [bindingFilter, setBindingFilter] = useState<'all' | 'bound' | 'unbound'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Selection & Per-Photo Quantity for printing (preserves order)
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [quantityById, setQuantityById] = useState<Record<string, number>>({});

  const [savedPresets, setSavedPresets] = useState<PhotoPrintPreset[]>(() =>
    storageService.getPhotoPrintPresets()
  );
  const initialConfig = useMemo(() => {
    const lastUsed = storageService.getLastPhotoPrintSettings();
    const initialPresets = storageService.getPhotoPrintPresets();
    const defaultPreset =
      initialPresets.find((p) => p.isDefault) || initialPresets[0] || null;
    const settings: PhotoPrintSettingsSnapshot =
      lastUsed || defaultPreset || DEFAULT_PHOTO_PRINT_SETTINGS;
    const selectedId = lastUsed
      ? lastUsed.selectedPresetId &&
        initialPresets.some((p) => p.id === lastUsed.selectedPresetId)
        ? lastUsed.selectedPresetId
        : ''
      : defaultPreset?.id || '';
    const matchedPreset = selectedId
      ? initialPresets.find((p) => p.id === selectedId) || null
      : null;
    return {
      settings,
      selectedId,
      presetName: matchedPreset?.name || '',
      hasLastUsed: Boolean(lastUsed),
    };
  }, []);

  const hasAutoAppliedInitialDefaultRef = useRef<boolean>(
    initialConfig.hasLastUsed || Boolean(initialConfig.selectedId)
  );
  const [selectedPresetId, setSelectedPresetId] = useState<string>(initialConfig.selectedId);
  const [presetNameInput, setPresetNameInput] = useState<string>(initialConfig.presetName);
  const [isSavingPreset, setIsSavingPreset] = useState<boolean>(false);

  // Photo Print Size Settings (in cm)
  const [sizePreset, setSizePreset] = useState<PhotoSizePreset>(initialConfig.settings.sizePreset);
  const [photoWidthCm, setPhotoWidthCm] = useState<number>(initialConfig.settings.photoWidthCm);
  const [photoHeightCm, setPhotoHeightCm] = useState<number>(initialConfig.settings.photoHeightCm);
  const [lockAspectRatio, setLockAspectRatio] = useState<boolean>(
    initialConfig.settings.lockAspectRatio
  );
  const [lockedRatio, setLockedRatio] = useState<number>(
    initialConfig.settings.photoHeightCm > 0
      ? initialConfig.settings.photoWidthCm / initialConfig.settings.photoHeightCm
      : 3.0 / 4.0
  );

  // Print Layout & Paper Size Settings
  const initialPaper = resolveSnapshotPaperDimensionsCm(initialConfig.settings);
  const [layout, setLayout] = useState<PhotoPrintLayout>(initialConfig.settings.layout);
  const [paperSizePreset, setPaperSizePreset] = useState<PaperSizePreset>(initialPaper.preset);
  const [paperOrientation, setPaperOrientation] = useState<'portrait' | 'landscape'>(
    initialConfig.settings.paperOrientation
  );
  const [paperWidthCm, setPaperWidthCm] = useState<number>(initialPaper.widthCm);
  const [paperHeightCm, setPaperHeightCm] = useState<number>(initialPaper.heightCm);
  const [gapMm, setGapMm] = useState<number>(initialConfig.settings.gapMm);
  const [horizontalAlign, setHorizontalAlign] = useState<PhotoHorizontalAlign>(
    initialConfig.settings.horizontalAlign
  );
  const [verticalAlign, setVerticalAlign] = useState<PhotoVerticalAlign>(
    initialConfig.settings.verticalAlign
  );
  const [marginsMm, setMarginsMm] = useState<PhotoMarginsMm>(initialConfig.settings.marginsMm);
  const [showCutLines, setShowCutLines] = useState<boolean>(initialConfig.settings.showCutLines);
  const [stripExtension, setStripExtension] = useState<boolean>(
    initialConfig.settings.stripExtension
  );
  const [showGuardianName, setShowGuardianName] = useState<boolean>(
    initialConfig.settings.showGuardianName
  );
  const [fitMode, setFitMode] = useState<'cover' | 'contain'>(initialConfig.settings.fitMode);
  const [previewZoom, setPreviewZoom] = useState<number>(0.48);
  const [isFullscreenPreviewOpen, setIsFullscreenPreviewOpen] = useState<boolean>(false);
  const [blockedPreviewUrl, setBlockedPreviewUrl] = useState<string | null>(null);

  // Safe Delete State
  const [blockedDeleteTarget, setBlockedDeleteTarget] = useState<{
    asset: ImageAsset;
    refs: ImageAssetReference[];
  } | null>(null);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<ImageAsset | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Quick Upload Guardian Photo
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);

  useEffect(() => {
    const refresh = () => {
      setAssets(storageService.getImageAssets());
      setGuardians(storageService.getGuardians());
      setUsageSummary(storageService.getFirestoreUsageSummary());
      setSavedPresets(storageService.getPhotoPrintPresets());
    };
    refresh();
    return storageService.subscribe(refresh);
  }, []);

  // Compute references map for every asset so badges & filters stay reactive
  const referencesByAssetId = useMemo(() => {
    const map = new Map<string, ImageAssetReference[]>();
    for (const asset of assets) {
      map.set(asset.id, storageService.getImageAssetReferences(asset));
    }
    return map;
  }, [assets, guardians]);

  // Clean up selectedIds if any selected asset was deleted externally
  useEffect(() => {
    const validIds = new Set(assets.map((a) => a.id));
    setSelectedIds((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [assets]);

  const categoryAssets = useMemo(() => {
    return categoryFilter === 'guardian_photo'
      ? assets.filter((a) => a.category === 'guardian_photo')
      : assets;
  }, [assets, categoryFilter]);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return categoryAssets.filter((asset) => {
      const refs = referencesByAssetId.get(asset.id) || [];
      if (bindingFilter === 'bound' && refs.length === 0) return false;
      if (bindingFilter === 'unbound' && refs.length > 0) return false;

      if (!q) return true;
      const inFileName = asset.fileName.toLowerCase().includes(q);
      const inRefs = refs.some(
        (r) =>
          r.label.toLowerCase().includes(q) ||
          (r.detail && r.detail.toLowerCase().includes(q))
      );
      return inFileName || inRefs;
    });
  }, [categoryAssets, bindingFilter, searchQuery, referencesByAssetId]);

  // Reset page when filter/search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [categoryFilter, bindingFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredAssets.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedAssets = useMemo(() => {
    const start = (safePage - 1) * ITEMS_PER_PAGE;
    return filteredAssets.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredAssets, safePage]);

  const unboundStats = useMemo(() => {
    let count = 0;
    let bytes = 0;
    for (const a of assets) {
      const refs = referencesByAssetId.get(a.id) || [];
      if (refs.length === 0) {
        count++;
        bytes += a.dataUrl ? a.dataUrl.length : a.compressedSize || 0;
      }
    }
    return { count, bytes };
  }, [assets, referencesByAssetId]);

  const selectedItems = useMemo(() => {
    const assetMap = new Map(assets.map((a) => [a.id, a]));
    return selectedIds
      .map((id) => {
        const asset = assetMap.get(id);
        if (!asset) return null;
        const rawQty = quantityById[id];
        const quantity =
          typeof rawQty === 'number' && Number.isFinite(rawQty)
            ? Math.max(1, Math.min(99, Math.floor(rawQty)))
            : 1;
        return { asset, quantity };
      })
      .filter((item): item is { asset: ImageAsset; quantity: number } => Boolean(item));
  }, [assets, selectedIds, quantityById]);

  const expandedSelectedAssets = useMemo(() => {
    const expanded: ImageAsset[] = [];
    for (const { asset, quantity } of selectedItems) {
      for (let i = 0; i < quantity; i++) {
        expanded.push(asset);
      }
    }
    return expanded;
  }, [selectedItems]);

  const effectiveGapMm = Math.max(0.5, Number.isFinite(gapMm) ? gapMm : 0.5);
  const effectivePhotoWidthCm = Math.max(
    1,
    Math.min(20, Number.isFinite(photoWidthCm) && photoWidthCm > 0 ? photoWidthCm : 3)
  );
  const effectivePhotoHeightCm = Math.max(
    1,
    Math.min(26, Number.isFinite(photoHeightCm) && photoHeightCm > 0 ? photoHeightCm : 4)
  );
  const effectivePhotoWidthMm = Number((effectivePhotoWidthCm * 10).toFixed(2));
  const effectivePhotoHeightMm = Number((effectivePhotoHeightCm * 10).toFixed(2));

  const effectivePaperWidthCm =
    paperSizePreset === 'a4'
      ? paperOrientation === 'portrait'
        ? 21
        : 29.7
      : Number(
          Math.max(
            3,
            Math.min(100, Number.isFinite(paperWidthCm) && paperWidthCm > 0 ? paperWidthCm : 29.7)
          ).toFixed(2)
        );
  const effectivePaperHeightCm =
    paperSizePreset === 'a4'
      ? paperOrientation === 'portrait'
        ? 29.7
        : 21
      : Number(
          Math.max(
            3,
            Math.min(100, Number.isFinite(paperHeightCm) && paperHeightCm > 0 ? paperHeightCm : 21)
          ).toFixed(2)
        );
  const effectivePaperWidthMm = Number((effectivePaperWidthCm * 10).toFixed(2));
  const effectivePaperHeightMm = Number((effectivePaperHeightCm * 10).toFixed(2));
  const effectivePaperOrientation: 'portrait' | 'landscape' =
    paperSizePreset === 'custom'
      ? effectivePaperWidthCm <= effectivePaperHeightCm
        ? 'portrait'
        : 'landscape'
      : paperOrientation;

  const currentSettingsSnapshot = useMemo<PhotoPrintSettingsSnapshot>(
    () => ({
      sizePreset,
      photoWidthCm: effectivePhotoWidthCm,
      photoHeightCm: effectivePhotoHeightCm,
      lockAspectRatio,
      layout,
      paperSizePreset,
      paperOrientation: effectivePaperOrientation,
      paperWidthCm: effectivePaperWidthCm,
      paperHeightCm: effectivePaperHeightCm,
      horizontalAlign,
      verticalAlign,
      gapMm: effectiveGapMm,
      marginsMm: {
        top: Math.max(0, Math.min(80, Number(marginsMm.top) || 0)),
        right: Math.max(0, Math.min(80, Number(marginsMm.right) || 0)),
        bottom: Math.max(0, Math.min(80, Number(marginsMm.bottom) || 0)),
        left: Math.max(0, Math.min(80, Number(marginsMm.left) || 0)),
      },
      showCutLines,
      stripExtension,
      showGuardianName,
      fitMode,
    }),
    [
      sizePreset,
      effectivePhotoWidthCm,
      effectivePhotoHeightCm,
      lockAspectRatio,
      layout,
      paperSizePreset,
      effectivePaperOrientation,
      effectivePaperWidthCm,
      effectivePaperHeightCm,
      horizontalAlign,
      verticalAlign,
      effectiveGapMm,
      marginsMm,
      showCutLines,
      stripExtension,
      showGuardianName,
      fitMode,
    ]
  );

  const selectedPreset = useMemo(
    () => savedPresets.find((p) => p.id === selectedPresetId) || null,
    [savedPresets, selectedPresetId]
  );

  const isSelectedPresetModified = useMemo(
    () => Boolean(selectedPreset && !arePhotoPrintSettingsEqual(currentSettingsSnapshot, selectedPreset)),
    [selectedPreset, currentSettingsSnapshot]
  );

  const suggestedPresetName = useMemo(
    () => buildSuggestedPresetName(currentSettingsSnapshot),
    [currentSettingsSnapshot]
  );

  const applyPhotoPrintSettings = (
    settings: PhotoPrintSettingsSnapshot,
    presetId = '',
    presetName?: string
  ) => {
    const resolvedPaper = resolveSnapshotPaperDimensionsCm(settings);
    setSizePreset(settings.sizePreset);
    setPhotoWidthCm(settings.photoWidthCm);
    setPhotoHeightCm(settings.photoHeightCm);
    setLockAspectRatio(settings.lockAspectRatio);
    setLockedRatio(
      settings.photoHeightCm > 0 ? settings.photoWidthCm / settings.photoHeightCm : 3.0 / 4.0
    );
    setLayout(settings.layout);
    setPaperSizePreset(resolvedPaper.preset);
    setPaperOrientation(settings.paperOrientation);
    setPaperWidthCm(resolvedPaper.widthCm);
    setPaperHeightCm(resolvedPaper.heightCm);
    setHorizontalAlign(settings.horizontalAlign);
    setVerticalAlign(settings.verticalAlign);
    setGapMm(settings.gapMm);
    setMarginsMm({ ...settings.marginsMm });
    setShowCutLines(settings.showCutLines);
    setStripExtension(settings.stripExtension);
    setShowGuardianName(settings.showGuardianName);
    setFitMode(settings.fitMode);
    setSelectedPresetId(presetId);
    if (presetName !== undefined) {
      setPresetNameInput(presetName);
    }
  };

  // Auto-apply default cloud preset on first load if no local draft existed
  useEffect(() => {
    if (hasAutoAppliedInitialDefaultRef.current || savedPresets.length === 0) return;
    const defaultPreset = savedPresets.find((p) => p.isDefault) || savedPresets[0];
    if (defaultPreset) {
      hasAutoAppliedInitialDefaultRef.current = true;
      applyPhotoPrintSettings(defaultPreset, defaultPreset.id, defaultPreset.name);
    }
  }, [savedPresets]);

  // Clear selectedPresetId if that preset was removed from another tab/device
  useEffect(() => {
    if (selectedPresetId && !savedPresets.some((p) => p.id === selectedPresetId)) {
      setSelectedPresetId('');
    }
  }, [savedPresets, selectedPresetId]);

  // Persist last-used settings locally (no Firestore write) for convenient tab switching
  useEffect(() => {
    storageService.saveLastPhotoPrintSettings({
      ...currentSettingsSnapshot,
      selectedPresetId,
    });
  }, [currentSettingsSnapshot, selectedPresetId]);

  const handleSelectSavedPreset = (preset: PhotoPrintPreset) => {
    applyPhotoPrintSettings(preset, preset.id, preset.name);
    onNotify(`เรียกใช้ชุดตั้งค่า "${preset.name}" แล้ว`, 'info');
  };

  const handleSaveNewPreset = async () => {
    const cleanName = presetNameInput.trim() || suggestedPresetName;
    setIsSavingPreset(true);
    try {
      const saved = await storageService.savePhotoPrintPreset({
        ...currentSettingsSnapshot,
        name: cleanName,
        isDefault: savedPresets.length === 0,
      });
      setSelectedPresetId(saved.id);
      setPresetNameInput(saved.name);
      onNotify(`บันทึกชุดตั้งค่า "${saved.name}" ลงฐานข้อมูลแล้ว`, 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกชุดตั้งค่าการพิมพ์ได้',
        'error'
      );
    } finally {
      setIsSavingPreset(false);
    }
  };

  const handleUpdateSelectedPreset = async () => {
    if (!selectedPreset) {
      await handleSaveNewPreset();
      return;
    }
    const cleanName = presetNameInput.trim() || selectedPreset.name;
    setIsSavingPreset(true);
    try {
      const updated = await storageService.savePhotoPrintPreset({
        ...currentSettingsSnapshot,
        id: selectedPreset.id,
        name: cleanName,
        isDefault: Boolean(selectedPreset.isDefault),
      });
      setSelectedPresetId(updated.id);
      setPresetNameInput(updated.name);
      onNotify(`อัปเดตชุดตั้งค่า "${updated.name}" เรียบร้อยแล้ว`, 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'ไม่สามารถอัปเดตชุดตั้งค่าการพิมพ์ได้',
        'error'
      );
    } finally {
      setIsSavingPreset(false);
    }
  };

  const handleSetDefaultPreset = async (presetId: string) => {
    setIsSavingPreset(true);
    try {
      await storageService.setDefaultPhotoPrintPreset(presetId);
      onNotify('ตั้งชุดตั้งค่านี้เป็นค่าเริ่มต้นเรียบร้อยแล้ว', 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'ไม่สามารถตั้งเป็นค่าเริ่มต้นได้',
        'error'
      );
    } finally {
      setIsSavingPreset(false);
    }
  };

  const handleDeletePreset = async (presetId: string) => {
    setIsSavingPreset(true);
    try {
      await storageService.deletePhotoPrintPreset(presetId);
      if (selectedPresetId === presetId) {
        setSelectedPresetId('');
        setPresetNameInput('');
      }
      onNotify('ลบชุดตั้งค่าการพิมพ์ออกจากฐานข้อมูลแล้ว', 'info');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'ไม่สามารถลบชุดตั้งค่าได้',
        'error'
      );
    } finally {
      setIsSavingPreset(false);
    }
  };

  const handleResetPrintSettingsToDefault = () => {
    applyPhotoPrintSettings(DEFAULT_PHOTO_PRINT_SETTINGS, '', '');
    onNotify('รีเซ็ตการตั้งค่าขนาดรูปและรูปแบบแถวเป็นค่าเริ่มต้นแล้ว', 'info');
  };

  const hasGuardianNames = useMemo(
    () => showGuardianName && hasLinkedGuardianNames(expandedSelectedAssets, guardians),
    [showGuardianName, expandedSelectedAssets, guardians]
  );

  const sheetMetrics = useMemo(
    () =>
      getPhotoPrintSheetMetrics(
        layout,
        effectivePaperOrientation,
        effectiveGapMm,
        showGuardianName,
        marginsMm,
        effectivePhotoWidthMm,
        effectivePhotoHeightMm,
        hasGuardianNames,
        effectivePaperWidthMm,
        effectivePaperHeightMm
      ),
    [
      layout,
      effectivePaperOrientation,
      effectiveGapMm,
      showGuardianName,
      marginsMm,
      effectivePhotoWidthMm,
      effectivePhotoHeightMm,
      hasGuardianNames,
      effectivePaperWidthMm,
      effectivePaperHeightMm,
    ]
  );

  const previewPages = useMemo(
    () =>
      paginatePhotoPrintAssets(
        expandedSelectedAssets,
        layout,
        effectivePaperOrientation,
        effectiveGapMm,
        showGuardianName,
        marginsMm,
        effectivePhotoWidthMm,
        effectivePhotoHeightMm,
        hasGuardianNames,
        effectivePaperWidthMm,
        effectivePaperHeightMm
      ),
    [
      expandedSelectedAssets,
      layout,
      effectivePaperOrientation,
      effectiveGapMm,
      showGuardianName,
      marginsMm,
      effectivePhotoWidthMm,
      effectivePhotoHeightMm,
      hasGuardianNames,
      effectivePaperWidthMm,
      effectivePaperHeightMm,
    ]
  );

  const handleSelectSizePreset = (preset: PhotoSizePreset) => {
    setSizePreset(preset);
    const matched = PHOTO_SIZE_PRESETS.find((p) => p.key === preset);
    if (matched) {
      setPhotoWidthCm(matched.widthCm);
      setPhotoHeightCm(matched.heightCm);
      setLockedRatio(matched.widthCm / matched.heightCm);
    }
  };

  const handleToggleAspectLock = () => {
    setLockAspectRatio((prev) => {
      const next = !prev;
      if (next) {
        const ratio = effectivePhotoWidthCm / effectivePhotoHeightCm;
        if (Number.isFinite(ratio) && ratio > 0) {
          setLockedRatio(ratio);
        }
      }
      return next;
    });
  };

  const handleWidthCmChange = (rawValue: string) => {
    const val = Number(rawValue);
    setSizePreset('custom');
    if (!Number.isFinite(val)) {
      setPhotoWidthCm(3);
      return;
    }
    setPhotoWidthCm(val);
    if (lockAspectRatio && val > 0 && lockedRatio > 0) {
      const nextHeight = Math.max(1, Math.min(26, Number((val / lockedRatio).toFixed(2))));
      setPhotoHeightCm(nextHeight);
    }
  };

  const handleWidthCmBlur = () => {
    const clampedWidth = Math.max(
      1,
      Math.min(
        20,
        Number((Number.isFinite(photoWidthCm) && photoWidthCm > 0 ? photoWidthCm : 3).toFixed(2))
      )
    );
    setPhotoWidthCm(clampedWidth);
    if (lockAspectRatio && lockedRatio > 0) {
      const syncedHeight = Math.max(
        1,
        Math.min(26, Number((clampedWidth / lockedRatio).toFixed(2)))
      );
      setPhotoHeightCm(syncedHeight);
    }
  };

  const handleHeightCmChange = (rawValue: string) => {
    const val = Number(rawValue);
    setSizePreset('custom');
    if (!Number.isFinite(val)) {
      setPhotoHeightCm(4);
      return;
    }
    setPhotoHeightCm(val);
    if (lockAspectRatio && val > 0 && lockedRatio > 0) {
      const nextWidth = Math.max(1, Math.min(20, Number((val * lockedRatio).toFixed(2))));
      setPhotoWidthCm(nextWidth);
    }
  };

  const handleHeightCmBlur = () => {
    const clampedHeight = Math.max(
      1,
      Math.min(
        26,
        Number((Number.isFinite(photoHeightCm) && photoHeightCm > 0 ? photoHeightCm : 4).toFixed(2))
      )
    );
    setPhotoHeightCm(clampedHeight);
    if (lockAspectRatio && lockedRatio > 0) {
      const syncedWidth = Math.max(
        1,
        Math.min(20, Number((clampedHeight * lockedRatio).toFixed(2)))
      );
      setPhotoWidthCm(syncedWidth);
    }
  };

  const handleMarginChange = (side: keyof PhotoMarginsMm, rawValue: string) => {
    const num = Number(rawValue);
    const clamped = Number.isFinite(num) ? Math.max(0, Math.min(80, num)) : 0;
    setMarginsMm((prev) => ({ ...prev, [side]: clamped }));
  };

  const applyUniformMargins = (mm: number) => {
    setMarginsMm({ top: mm, right: mm, bottom: mm, left: mm });
  };

  const handleSelectLayout = (nextLayout: PhotoPrintLayout) => {
    setLayout(nextLayout);
    // Smart default orientation per layout when in A4 mode (preserve custom paper dimensions)
    if (paperSizePreset === 'a4') {
      if (nextLayout === 'vertical') {
        setPaperOrientation('portrait');
        setPaperWidthCm(21);
        setPaperHeightCm(29.7);
      } else {
        setPaperOrientation('landscape');
        setPaperWidthCm(29.7);
        setPaperHeightCm(21);
      }
    }
  };

  const handleSelectA4Paper = (orientation: 'portrait' | 'landscape') => {
    setPaperSizePreset('a4');
    setPaperOrientation(orientation);
    setPaperWidthCm(orientation === 'portrait' ? 21 : 29.7);
    setPaperHeightCm(orientation === 'portrait' ? 29.7 : 21);
  };

  const handleSelectCustomPaper = () => {
    setPaperSizePreset('custom');
    setPaperWidthCm(effectivePaperWidthCm);
    setPaperHeightCm(effectivePaperHeightCm);
  };

  const handlePaperWidthCmChange = (rawValue: string) => {
    const val = Number(rawValue);
    setPaperSizePreset('custom');
    if (!Number.isFinite(val)) {
      setPaperWidthCm(21);
      return;
    }
    setPaperWidthCm(val);
  };

  const handlePaperWidthCmBlur = () => {
    const clamped = Math.max(
      3,
      Math.min(100, Number((Number.isFinite(paperWidthCm) && paperWidthCm > 0 ? paperWidthCm : 21).toFixed(2)))
    );
    setPaperWidthCm(clamped);
  };

  const handlePaperHeightCmChange = (rawValue: string) => {
    const val = Number(rawValue);
    setPaperSizePreset('custom');
    if (!Number.isFinite(val)) {
      setPaperHeightCm(29.7);
      return;
    }
    setPaperHeightCm(val);
  };

  const handlePaperHeightCmBlur = () => {
    const clamped = Math.max(
      3,
      Math.min(100, Number((Number.isFinite(paperHeightCm) && paperHeightCm > 0 ? paperHeightCm : 29.7).toFixed(2)))
    );
    setPaperHeightCm(clamped);
  };

  const handleSwapPaperDimensions = () => {
    const nextW = effectivePaperHeightCm;
    const nextH = effectivePaperWidthCm;
    if (paperSizePreset === 'a4') {
      const nextOrientation = paperOrientation === 'portrait' ? 'landscape' : 'portrait';
      handleSelectA4Paper(nextOrientation);
      return;
    }
    setPaperWidthCm(nextW);
    setPaperHeightCm(nextH);
    setPaperOrientation(nextW <= nextH ? 'portrait' : 'landscape');
  };

  const getAssetQuantity = (assetId: string): number => {
    const raw = quantityById[assetId];
    return typeof raw === 'number' && Number.isFinite(raw)
      ? Math.max(1, Math.min(99, Math.floor(raw)))
      : 1;
  };

  const setAssetQuantity = (assetId: string, nextQty: number) => {
    const clamped = Number.isFinite(nextQty) ? Math.max(1, Math.min(99, Math.floor(nextQty))) : 1;
    setSelectedIds((prev) => (prev.includes(assetId) ? prev : [...prev, assetId]));
    setQuantityById((prev) => ({ ...prev, [assetId]: clamped }));
  };

  const toggleSelectAsset = (assetId: string) => {
    const isAlreadySelected = selectedIds.includes(assetId);
    if (isAlreadySelected) {
      setSelectedIds((prev) => prev.filter((id) => id !== assetId));
      setQuantityById((prev) => {
        if (!(assetId in prev)) return prev;
        const next = { ...prev };
        delete next[assetId];
        return next;
      });
    } else {
      setSelectedIds((prev) => [...prev, assetId]);
      setQuantityById((prev) => ({ ...prev, [assetId]: prev[assetId] || 1 }));
    }
  };

  const handleSelectAllFiltered = () => {
    const filteredIds = filteredAssets.map((a) => a.id);
    setSelectedIds((prev) => {
      const merged = new Set(prev);
      filteredIds.forEach((id) => merged.add(id));
      return Array.from(merged);
    });
    setQuantityById((prev) => {
      const next = { ...prev };
      filteredIds.forEach((id) => {
        if (!next[id]) next[id] = 1;
      });
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedIds([]);
    setQuantityById({});
  };

  const moveSelectedItem = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= selectedIds.length) return;
    setSelectedIds((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(targetIdx, 0, item);
      return next;
    });
  };

  const handleRequestDeleteAsset = (asset: ImageAsset) => {
    // Re-evaluate fresh references right at delete time
    const freshRefs = storageService.getImageAssetReferences(asset);
    if (freshRefs.length > 0) {
      setBlockedDeleteTarget({ asset, refs: freshRefs });
      onNotify(
        `ไม่สามารถลบรูป "${asset.fileName}" ได้ เนื่องจากถูกผูกกับข้อมูลอยู่ ${freshRefs.length} รายการ`,
        'error'
      );
      return;
    }
    setConfirmDeleteTarget(asset);
  };

  const handleConfirmDeleteAsset = async () => {
    if (!confirmDeleteTarget) return;
    const target = confirmDeleteTarget;

    // Double-check before executing actual deletion
    const freshRefs = storageService.getImageAssetReferences(target);
    if (freshRefs.length > 0) {
      setConfirmDeleteTarget(null);
      setBlockedDeleteTarget({ asset: target, refs: freshRefs });
      onNotify(
        `ไม่สามารถลบรูป "${target.fileName}" ได้ เนื่องจากถูกผูกกับข้อมูลในระบบ`,
        'error'
      );
      return;
    }

    setIsDeleting(true);
    try {
      await storageService.deleteImageAsset(target.id);
      setSelectedIds((prev) => prev.filter((id) => id !== target.id));
      setConfirmDeleteTarget(null);
      setUsageSummary(storageService.getFirestoreUsageSummary());
      onNotify(`ลบรูปภาพ "${target.fileName}" ออกจากระบบเรียบร้อยแล้ว`, 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'ไม่สามารถลบรูปภาพออกจาก Firebase ได้',
        'error'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const handleUploadNewPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setIsUploading(true);
    let newUploadedCount = 0;
    let duplicateCount = 0;
    const newlyUploadedIds: string[] = [];

    try {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) continue;
        const summary = await storageService.uploadGuardianPhoto(file, file.name);
        if (summary.isDuplicate) {
          duplicateCount++;
        } else {
          newUploadedCount++;
        }
        newlyUploadedIds.push(summary.photoAssetId);
      }
      if (newlyUploadedIds.length > 0) {
        setSelectedIds((prev) => Array.from(new Set([...prev, ...newlyUploadedIds])));
        setUsageSummary(storageService.getFirestoreUsageSummary());
        if (duplicateCount > 0 && newUploadedCount === 0) {
          onNotify(
            `พบไฟล์รูปภาพที่มีอยู่ในระบบแล้ว ${duplicateCount} รูป ระบบได้เลือกรูปที่มีอยู่ในระบบให้ใช้งานแทนการอัปโหลดซ้ำ`,
            'info'
          );
        } else if (duplicateCount > 0 && newUploadedCount > 0) {
          onNotify(
            `อัปโหลดรูปใหม่ ${newUploadedCount} รูป และพบไฟล์ซ้ำที่มีอยู่ในระบบแล้ว ${duplicateCount} รูป (ใช้รูปที่มีในระบบ)`,
            'info'
          );
        } else {
          onNotify(`อัปโหลดรูปผู้ปกครองสำเร็จ ${newUploadedCount} รูป และเลือกพร้อมพิมพ์แล้ว`, 'success');
        }
      } else {
        onNotify('กรุณาเลือกไฟล์รูปภาพที่ถูกต้อง', 'error');
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'อัปโหลดรูปภาพไม่สำเร็จ',
        'error'
      );
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleOpenPrintPreviewTab = () => {
    if (expandedSelectedAssets.length === 0) {
      onNotify('กรุณาเลือกรูปผู้ปกครองอย่างน้อย 1 รูปก่อนสั่งพิมพ์', 'error');
      return;
    }

    const currentUser = storageService.getCurrentUser();
    const payload: PrintPreviewPayload = {
      id: `prev_photo_${Date.now()}`,
      createdAt: new Date().toISOString(),
      side: 'photo',
      trayConfig: storageService.getTrayConfig(),
      enableSlot1: false,
      enableSlot2: false,
      photoPrintConfig: {
        layout,
        paperSizePreset,
        paperOrientation: effectivePaperOrientation,
        paperWidthMm: effectivePaperWidthMm,
        paperHeightMm: effectivePaperHeightMm,
        photoWidthMm: effectivePhotoWidthMm,
        photoHeightMm: effectivePhotoHeightMm,
        gapMm: effectiveGapMm,
        horizontalAlign,
        verticalAlign,
        marginsMm,
        showCutLines,
        stripExtension,
        showGuardianName,
        fitMode,
        assetIds: expandedSelectedAssets.map((a) => a.id),
      },
      operatorName: currentUser?.fullName || 'เจ้าหน้าที่ผู้พิมพ์',
    };

    const result = openPrintPreviewInNewTab(payload);
    if (result.opened) {
      setBlockedPreviewUrl(null);
      onNotify('เปิดหน้าตัวอย่างการพิมพ์ในแท็บใหม่เรียบร้อยแล้ว', 'success');
    } else {
      setBlockedPreviewUrl(result.url);
      onNotify('เบราว์เซอร์บล็อกป๊อปอัป กรุณากดลิงก์เปิดแท็บตัวอย่างด้านล่าง หรือดูตัวอย่างเต็มจอ', 'info');
    }
  };

  const quotaPct = usageSummary.usedPercentage;
  const barColor =
    quotaPct >= 90 ? 'bg-rose-600' : quotaPct >= 70 ? 'bg-amber-500' : 'bg-emerald-600';

  const pageNumbers = useMemo(() => {
    const pages: number[] = [];
    for (let i = 1; i <= totalPages; i++) pages.push(i);
    return pages;
  }, [totalPages]);

  return (
    <div className="space-y-6">
      {/* Header & Firestore Free Quota Overview */}
      <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
              <ImageIcon className="w-5 h-5 text-blue-600 shrink-0" />
              <span>
                พิมพ์รูปผู้ปกครอง ({effectivePhotoWidthCm} × {effectivePhotoHeightCm} ซม.)
              </span>
            </h2>
            <p className="text-xs text-slate-500 font-sarabun mt-1.5 leading-relaxed">
              เลือกรูปผู้ปกครอง กำหนดขนาดพิมพ์ (<strong>1 นิ้ว</strong>, <strong>1.5 นิ้ว</strong>,{' '}
              <strong>2 นิ้ว</strong> หรือกรอกเองเป็น <strong>ซม.</strong>) และระบุจำนวนรูปต่อรายการได้ตามต้องการ
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap pt-1">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleUploadNewPhoto}
              className="hidden"
            />
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
            >
              {isUploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              <span>{isUploading ? 'กำลังอัปโหลด...' : 'อัปโหลดรูปผู้ปกครองเพิ่ม'}</span>
            </button>

            <span className="text-[11px] text-slate-500 font-sarabun">
              เลือกแล้ว <strong className="text-slate-700 font-mono">{selectedItems.length}</strong> รายการ
              {' '}• พิมพ์รวม{' '}
              <strong className="text-blue-700 font-mono">{expandedSelectedAssets.length}</strong> รูป
            </span>
          </div>
        </div>

        {/* Firestore Free Tier Storage Quota Card */}
        <div className="lg:col-span-7 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-3.5">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <HardDrive className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <span>พื้นที่จัดเก็บ Firestore (โควตาบริการฟรี 1 GiB)</span>
                  <span className="px-2 py-0.5 text-[10px] font-mono font-bold rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                    Spark Free Plan
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 font-sarabun mt-0.5">
                  คำนวณปริมาณพื้นที่โดยรวมทั้งหมดบน Firestore ({usageSummary.totalDocuments.toLocaleString()} เอกสาร)
                </p>
              </div>
            </div>

            <div className="text-right">
              <div className="text-sm font-bold font-mono text-slate-900">
                {formatBytesDetailed(usageSummary.totalUsedBytes)}{' '}
                <span className="text-xs font-normal text-slate-400">/ 1.00 GiB (1,024 MB)</span>
              </div>
              <div className="text-[11px] font-mono text-emerald-700 font-semibold">
                ใช้งาน {quotaPct < 0.01 && usageSummary.totalUsedBytes > 0 ? '< 0.01' : quotaPct.toFixed(2)}% • คงเหลือ{' '}
                {formatBytesDetailed(usageSummary.remainingBytes)}
              </div>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200/70">
            <div
              className={`h-full ${barColor} transition-all duration-300`}
              style={{
                width: `${usageSummary.totalUsedBytes > 0 ? Math.max(0.8, Math.min(100, quotaPct)) : 0}%`,
              }}
            />
          </div>

          {/* Breakdown Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {usageSummary.breakdown.map((item) => (
              <div
                key={item.key}
                className="p-2 rounded-xl bg-slate-50 border border-slate-200/70 text-left"
              >
                <div className="text-[10px] text-slate-500 font-sarabun truncate" title={item.label}>
                  {item.label}
                </div>
                <div className="text-xs font-bold font-mono text-slate-800 mt-0.5">
                  {formatBytesDetailed(item.bytes)}
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  {item.count} รายการ
                </div>
              </div>
            ))}
          </div>

          {unboundStats.count > 0 && (
            <div className="flex items-center justify-between gap-2 px-3 py-2 bg-amber-50/80 border border-amber-200/80 rounded-xl text-[11px] text-amber-900 font-sarabun">
              <span>
                พบรูปภาพที่ไม่ได้ผูกกับข้อมูลใดๆ จำนวน <strong>{unboundStats.count}</strong> ไฟล์ (สามารถลบออกเพื่อคืนพื้นที่ได้ประมาณ{' '}
                <strong className="font-mono">{formatBytesDetailed(unboundStats.bytes)}</strong>)
              </span>
              <button
                type="button"
                onClick={() => setBindingFilter('unbound')}
                className="px-2.5 py-1 bg-white hover:bg-amber-100 text-amber-800 font-bold rounded-lg border border-amber-300 shrink-0 cursor-pointer transition-colors"
              >
                กรองดูรูปที่ลบได้
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Full-Width Print Settings Panel (spanning across both columns above Photo Library & Print Preview) */}
      <div className="no-print bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h3 className="text-sm font-bold text-slate-800">
              ตั้งค่าการพิมพ์ ขนาดรูป และรูปแบบแถว
            </h3>
            <p className="text-[11px] text-slate-500 font-sarabun">
              ขนาดภาพพิมพ์จริง: กว้าง <strong>{effectivePhotoWidthCm} ซม.</strong> × สูง{' '}
              <strong>{effectivePhotoHeightCm} ซม.</strong> ({effectivePhotoWidthMm} ×{' '}
              {effectivePhotoHeightMm} มม.) • กระดาษ:{' '}
              <strong>
                {paperSizePreset === 'a4'
                  ? `A4 ${paperOrientation === 'portrait' ? 'แนวตั้ง' : 'แนวนอน'} (${effectivePaperWidthCm} × ${effectivePaperHeightCm} ซม.)`
                  : `กำหนดเอง (${effectivePaperWidthCm} × ${effectivePaperHeightCm} ซม.)`}
              </strong>{' '}
              พร้อมชื่อรูป
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={expandedSelectedAssets.length === 0}
              onClick={() => setIsFullscreenPreviewOpen(true)}
              className="px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>ขยายตัวอย่าง</span>
            </button>
            <button
              type="button"
              disabled={expandedSelectedAssets.length === 0}
              onClick={handleOpenPrintPreviewTab}
              className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-4 h-4" />
              <span>หน้าตัวอย่าง / สั่งพิมพ์ ({expandedSelectedAssets.length})</span>
            </button>
          </div>
        </div>

        {blockedPreviewUrl && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between gap-2 text-xs">
            <span className="text-amber-900 font-sarabun">
              เบราว์เซอร์บล็อกการเปิดแท็บใหม่อัตโนมัติ กดปุ่มขวาเพื่อเปิดหน้าตัวอย่างการพิมพ์:
            </span>
            <a
              href={blockedPreviewUrl}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 bg-amber-600 text-white font-bold rounded-lg flex items-center gap-1 shrink-0"
            >
              <span>เปิดแท็บพิมพ์</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {/* 3-Column Full-Width Settings Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* Column 1: Saved Print Settings Presets (Save & 1-Click Recall) */}
          <div className="xl:col-span-4 p-3 bg-blue-50/50 rounded-xl border border-blue-200/80 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <Bookmark className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span className="text-[11px] font-bold text-slate-800">
                  ชุดตั้งค่าที่บันทึกไว้ (เรียกใช้ด่วน)
                </span>
                <span className="text-[10px] font-mono font-semibold text-blue-700 bg-white border border-blue-200 px-1.5 py-0.5 rounded-md">
                  {savedPresets.length} ชุด
                </span>
              </div>
              <button
                type="button"
                onClick={handleResetPrintSettingsToDefault}
                className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-semibold text-slate-600 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                title="คืนค่าตั้งต้น (1.5 นิ้ว • แนวนอน • A4 แนวนอน)"
              >
                <RotateCcw className="w-3 h-3" />
                <span>รีเซ็ตค่าเริ่มต้น</span>
              </button>
            </div>

            {/* Save / Update Controls */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5">
              <input
                type="text"
                maxLength={150}
                value={presetNameInput}
                onChange={(e) => setPresetNameInput(e.target.value)}
                placeholder={`ชื่อชุดตั้งค่า (ว่างไว้: ${suggestedPresetName})`}
                className="flex-1 min-w-0 px-2.5 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 font-sarabun focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <div className="flex items-center gap-1.5 shrink-0">
                {selectedPreset && (
                  <button
                    type="button"
                    disabled={isSavingPreset}
                    onClick={handleUpdateSelectedPreset}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50 ${
                      isSelectedPresetModified
                        ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-xs'
                        : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                    }`}
                    title={`บันทึกทับชุดตั้งค่า "${selectedPreset.name}"`}
                  >
                    {isSavingPreset ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>{isSelectedPresetModified ? 'บันทึกทับ (มีการแก้)' : 'บันทึกทับ'}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={isSavingPreset}
                  onClick={handleSaveNewPreset}
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-[11px] font-bold flex items-center gap-1 shadow-xs transition-all cursor-pointer disabled:opacity-50"
                  title="บันทึกค่าขนาดรูป ขนาดกระดาษ รูปแบบแถว และขอบกระดาษปัจจุบันเป็นชุดใหม่"
                >
                  {isSavingPreset ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>บันทึกเพิ่ม</span>
                </button>
              </div>
            </div>

            {/* Preset List */}
            {savedPresets.length === 0 ? (
              <div className="p-2.5 bg-white/80 rounded-xl border border-dashed border-blue-200 text-[11px] text-slate-500 font-sarabun">
                ยังไม่มีชุดตั้งค่าที่บันทึกไว้ — ปรับขนาดรูป ขนาดกระดาษ รูปแบบแถว และระยะขอบ แล้วกด{' '}
                <strong className="text-blue-700">&quot;บันทึกเพิ่ม&quot;</strong>{' '}
                เพื่อเก็บไว้เรียกใช้ใน 1 คลิก
              </div>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                {savedPresets.map((preset) => {
                  const isActive = selectedPresetId === preset.id;
                  const layoutLabel = preset.layout === 'vertical' ? 'แนวตั้ง' : 'แนวนอน';
                  const resolvedPaper = resolveSnapshotPaperDimensionsCm(preset);
                  const paperLabel =
                    resolvedPaper.preset === 'custom'
                      ? `กระดาษ ${resolvedPaper.widthCm}×${resolvedPaper.heightCm} ซม.`
                      : preset.paperOrientation === 'portrait'
                        ? 'A4 ตั้ง'
                        : 'A4 นอน';
                  return (
                    <div
                      key={preset.id}
                      className={`p-2 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                        isActive
                          ? 'bg-white border-blue-400 ring-1 ring-blue-200 shadow-2xs'
                          : 'bg-white/90 border-slate-200 hover:border-blue-300 hover:bg-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectSavedPreset(preset)}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {preset.isDefault && (
                            <Star className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />
                          )}
                          <span className="text-xs font-bold text-slate-800 truncate">
                            {preset.name}
                          </span>
                          {isActive && (
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                                isSelectedPresetModified
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-blue-100 text-blue-700'
                              }`}
                            >
                              {isSelectedPresetModified ? 'แก้ไขจากชุดนี้' : 'ใช้งานอยู่'}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 font-sarabun truncate mt-0.5">
                          {preset.photoWidthCm}×{preset.photoHeightCm} ซม. • {layoutLabel} •{' '}
                          {paperLabel} • ห่าง {preset.gapMm} มม. • ขอบ{' '}
                          {preset.marginsMm.top}/{preset.marginsMm.right}/
                          {preset.marginsMm.bottom}/{preset.marginsMm.left} มม.
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        {!preset.isDefault && (
                          <button
                            type="button"
                            disabled={isSavingPreset}
                            onClick={() => handleSetDefaultPreset(preset.id)}
                            className="p-1 text-slate-400 hover:text-amber-500 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                            title="ตั้งเป็นค่าเริ่มต้นเมื่อเปิดหน้านี้"
                          >
                            <Star className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isSavingPreset}
                          onClick={() => handleDeletePreset(preset.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                          title="ลบชุดตั้งค่านี้ออกจากฐานข้อมูล"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Column 2: Photo Size (cm) & Paper Size (cm) */}
          <div className="xl:col-span-4 space-y-3">
            {/* Photo Size Selection (1 in, 1.5 in, 2 in, Custom cm) */}
            <div className="p-3 bg-slate-50/90 rounded-xl border border-slate-200/80 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                  <Ruler className="w-3.5 h-3.5 text-blue-600" />
                  <span>กำหนดขนาดรูปที่พิมพ์ (ซม.)</span>
                </label>
                <span className="text-[11px] font-mono font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
                  {effectivePhotoWidthCm} × {effectivePhotoHeightCm} ซม. ({effectivePhotoWidthMm} ×{' '}
                  {effectivePhotoHeightMm} มม.)
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {PHOTO_SIZE_PRESETS.map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    onClick={() => handleSelectSizePreset(preset.key)}
                    className={`py-1.5 px-2 rounded-xl border text-center transition-all cursor-pointer ${
                      sizePreset === preset.key
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="text-xs font-bold">{preset.label}</div>
                    <div
                      className={`text-[10px] font-mono ${
                        sizePreset === preset.key ? 'text-blue-100' : 'text-slate-400'
                      }`}
                    >
                      {preset.widthCm} × {preset.heightCm} ซม.
                    </div>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handleSelectSizePreset('custom')}
                  className={`py-1.5 px-2 rounded-xl border text-center transition-all cursor-pointer ${
                    sizePreset === 'custom'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className="text-xs font-bold">กรอกเอง</div>
                  <div
                    className={`text-[10px] font-sarabun ${
                      sizePreset === 'custom' ? 'text-blue-100' : 'text-slate-400'
                    }`}
                  >
                    ระบุเป็น ซม.
                  </div>
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
                <span className="text-[10px] text-slate-500 font-sarabun">
                  {lockAspectRatio
                    ? `สัดส่วนคงที่ (กว้าง:สูง = ${lockedRatio.toFixed(2)})`
                    : 'ปรับความกว้างและความสูงแยกอิสระ'}
                </span>
                <button
                  type="button"
                  onClick={handleToggleAspectLock}
                  aria-pressed={lockAspectRatio}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-all cursor-pointer ${
                    lockAspectRatio
                      ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                  title={
                    lockAspectRatio
                      ? 'คลิกเพื่อปิดการล็อกสัดส่วนความกว้างและความสูง'
                      : 'คลิกเพื่อเปิดล็อกสัดส่วนความกว้างและความสูงให้สัมพันธ์กัน'
                  }
                >
                  {lockAspectRatio ? (
                    <>
                      <Lock className="w-3.5 h-3.5 text-blue-600" />
                      <span>ล็อกสัดส่วน: เปิด</span>
                    </>
                  ) : (
                    <>
                      <Unlock className="w-3.5 h-3.5 text-slate-400" />
                      <span>ล็อกสัดส่วน: ปิด</span>
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label
                    htmlFor="photo-width-cm"
                    className="block text-[10px] font-semibold text-slate-600 font-sarabun"
                  >
                    ความกว้างรูป (ซม.)
                  </label>
                  <div className="relative">
                    <input
                      id="photo-width-cm"
                      type="number"
                      min={1}
                      max={20}
                      step={0.1}
                      value={photoWidthCm}
                      onChange={(e) => handleWidthCmChange(e.target.value)}
                      onBlur={handleWidthCmBlur}
                      className="w-full pl-2.5 pr-9 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 font-sarabun">
                      ซม.
                    </span>
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="photo-height-cm"
                    className="block text-[10px] font-semibold text-slate-600 font-sarabun"
                  >
                    ความสูงรูป (ซม.)
                  </label>
                  <div className="relative">
                    <input
                      id="photo-height-cm"
                      type="number"
                      min={1}
                      max={26}
                      step={0.1}
                      value={photoHeightCm}
                      onChange={(e) => handleHeightCmChange(e.target.value)}
                      onBlur={handleHeightCmBlur}
                      className="w-full pl-2.5 pr-9 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 font-sarabun">
                      ซม.
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Custom Paper Size Selection (A4 Portrait / A4 Landscape / Custom Width & Length in cm) */}
            <div className="p-3 bg-slate-50/90 rounded-xl border border-slate-200/80 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-emerald-600" />
                  <span>กำหนดขนาดกระดาษ (ซม.)</span>
                </label>
                <span className="text-[11px] font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  {effectivePaperWidthCm} × {effectivePaperHeightCm} ซม. ({effectivePaperWidthMm} ×{' '}
                  {effectivePaperHeightMm} มม.)
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSelectA4Paper('portrait')}
                  className={`py-1.5 px-2 rounded-xl border text-center transition-all cursor-pointer ${
                    paperSizePreset === 'a4' && paperOrientation === 'portrait'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className="text-[11px] font-bold">A4 แนวตั้ง</div>
                  <div
                    className={`text-[10px] font-mono ${
                      paperSizePreset === 'a4' && paperOrientation === 'portrait'
                        ? 'text-emerald-100'
                        : 'text-slate-400'
                    }`}
                  >
                    21 × 29.7 ซม.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectA4Paper('landscape')}
                  className={`py-1.5 px-2 rounded-xl border text-center transition-all cursor-pointer ${
                    paperSizePreset === 'a4' && paperOrientation === 'landscape'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className="text-[11px] font-bold">A4 แนวนอน</div>
                  <div
                    className={`text-[10px] font-mono ${
                      paperSizePreset === 'a4' && paperOrientation === 'landscape'
                        ? 'text-emerald-100'
                        : 'text-slate-400'
                    }`}
                  >
                    29.7 × 21 ซม.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={handleSelectCustomPaper}
                  className={`py-1.5 px-2 rounded-xl border text-center transition-all cursor-pointer ${
                    paperSizePreset === 'custom'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <div className="text-[11px] font-bold">กำหนดเอง</div>
                  <div
                    className={`text-[10px] font-sarabun ${
                      paperSizePreset === 'custom' ? 'text-emerald-100' : 'text-slate-400'
                    }`}
                  >
                    ระบุเป็น ซม.
                  </div>
                </button>
              </div>

              <div className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-5 space-y-1">
                  <label
                    htmlFor="paper-width-cm"
                    className="block text-[10px] font-semibold text-slate-600 font-sarabun"
                  >
                    ความกว้างกระดาษ (ซม.)
                  </label>
                  <div className="relative">
                    <input
                      id="paper-width-cm"
                      type="number"
                      min={3}
                      max={100}
                      step={0.1}
                      value={paperWidthCm}
                      onChange={(e) => handlePaperWidthCmChange(e.target.value)}
                      onBlur={handlePaperWidthCmBlur}
                      className="w-full pl-2.5 pr-9 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 font-sarabun">
                      ซม.
                    </span>
                  </div>
                </div>

                <div className="col-span-2 flex justify-center pb-0.5">
                  <button
                    type="button"
                    onClick={handleSwapPaperDimensions}
                    className="w-full py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
                    title="สลับความกว้างและความยาวกระดาษ"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="col-span-5 space-y-1">
                  <label
                    htmlFor="paper-height-cm"
                    className="block text-[10px] font-semibold text-slate-600 font-sarabun"
                  >
                    ความยาวกระดาษ (ซม.)
                  </label>
                  <div className="relative">
                    <input
                      id="paper-height-cm"
                      type="number"
                      min={3}
                      max={100}
                      step={0.1}
                      value={paperHeightCm}
                      onChange={(e) => handlePaperHeightCmChange(e.target.value)}
                      onBlur={handlePaperHeightCmBlur}
                      className="w-full pl-2.5 pr-9 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 font-sarabun">
                      ซม.
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Column 3: Layout Mode, Alignment, Gap & Margins, Formatting */}
          <div className="xl:col-span-4 space-y-3 text-xs">
            {/* Layout Mode */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-slate-700">
                เลือกรูปแบบการจัดเรียง (เต็มแถวขึ้นแถวใหม่)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectLayout('vertical')}
                  className={`py-2 px-3 rounded-xl border font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    layout === 'vertical'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Rows3 className="w-4 h-4" />
                  <span>เรียงแนวตั้ง</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectLayout('horizontal')}
                  className={`py-2 px-3 rounded-xl border font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    layout === 'horizontal'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Columns3 className="w-4 h-4" />
                  <span>เรียงแนวนอน</span>
                </button>
              </div>
            </div>

            {/* Alignment Controls (Left / Right / Top / Bottom) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-slate-700">
                  การจัดชิดแนวนอน
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { key: 'left', label: 'ซ้าย', Icon: AlignLeft },
                      { key: 'center', label: 'กลาง', Icon: AlignCenter },
                      { key: 'right', label: 'ขวา', Icon: AlignRight },
                    ] as const
                  ).map(({ key, label, Icon }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setHorizontalAlign(key)}
                      className={`py-1.5 px-1.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                        horizontalAlign === key
                          ? 'bg-slate-800 text-white border-slate-800 shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-slate-700">
                  การจัดชิดแนวตั้ง
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { key: 'top', label: 'ชิดบน' },
                      { key: 'center', label: 'กลาง' },
                      { key: 'bottom', label: 'ชิดล่าง' },
                    ] as const
                  ).map(({ key, label }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setVerticalAlign(key)}
                      className={`py-1.5 px-1.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1 transition-all cursor-pointer ${
                        verticalAlign === key
                          ? 'bg-slate-800 text-white border-slate-800 shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Gap (>= 0.5mm) & Paper Margins */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="block text-[11px] font-bold text-slate-700">
                    ระยะห่างระหว่างรูป (ขั้นต่ำ 0.5 มม.)
                  </label>
                  <div className="flex items-center gap-1">
                    {[0.5, 1, 2, 4, 6].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setGapMm(preset)}
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold border transition-colors cursor-pointer ${
                          effectiveGapMm === preset
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min={0.5}
                    max={30}
                    step={0.5}
                    value={gapMm}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setGapMm(Number.isFinite(val) ? val : 0.5);
                    }}
                    onBlur={() => setGapMm((prev) => Math.max(0.5, Math.min(30, prev || 0.5)))}
                    className="w-full pl-2.5 pr-9 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 font-sarabun">
                    มม.
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-[11px] font-bold text-slate-700">
                    ระยะขอบกระดาษ (มม.)
                  </label>
                  <div className="flex items-center gap-1">
                    {[0, 5, 10, 15].map((preset) => {
                      const isActive =
                        marginsMm.top === preset &&
                        marginsMm.bottom === preset &&
                        marginsMm.left === preset &&
                        marginsMm.right === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => applyUniformMargins(preset)}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold border cursor-pointer transition-colors ${
                            isActive
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                          }`}
                          title={`ตั้งขอบกระดาษทุกด้านเป็น ${preset} มม.`}
                        >
                          {preset}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { key: 'top', label: 'บน' },
                      { key: 'bottom', label: 'ล่าง' },
                      { key: 'left', label: 'ซ้าย' },
                      { key: 'right', label: 'ขวา' },
                    ] as const
                  ).map(({ key, label }) => (
                    <div key={key} className="space-y-0.5">
                      <span className="block text-[10px] text-slate-500 font-sarabun text-center">
                        ขอบ{label}
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={80}
                        step={0.5}
                        value={marginsMm[key]}
                        onChange={(e) => handleMarginChange(key, e.target.value)}
                        className="w-full px-1.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono font-bold text-center text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Extra Formatting Options */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-2 border-t border-slate-100 text-[11px] text-slate-700 font-sarabun">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showCutLines}
                  onChange={(e) => setShowCutLines(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>
                  เส้นประตัดขอบ {effectivePhotoWidthCm}×{effectivePhotoHeightCm} ซม.
                </span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={stripExtension}
                  onChange={(e) => setStripExtension(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>ซ่อนนามสกุลไฟล์</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showGuardianName}
                  onChange={(e) => setShowGuardianName(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>แสดงชื่อผู้ปกครองกำกับ</span>
              </label>
              <select
                value={fitMode}
                onChange={(e) => setFitMode(e.target.value as 'cover' | 'contain')}
                className="px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-semibold text-slate-700"
              >
                <option value="cover">ครอบภาพเต็มกรอบ (Cover)</option>
                <option value="contain">ภาพเต็มใบไม่ตัดขอบ (Contain)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Selected Order & Per-Photo Quantity List */}
        {selectedItems.length > 0 && (
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-[11px] font-bold text-slate-600">
                ลำดับและจำนวนรูปที่จะพิมพ์ ({selectedItems.length} รายการ • รวม{' '}
                <span className="text-blue-700">{expandedSelectedAssets.length} รูป</span> • จัดวาง{' '}
                {previewPages.length} แผ่น):
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2 max-h-44 overflow-y-auto pr-1">
              {selectedItems.map(({ asset, quantity }, idx) => (
                <div
                  key={asset.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-blue-50/80 border border-blue-200 rounded-xl text-[11px] text-blue-950"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-mono font-bold text-blue-700 shrink-0">
                      #{idx + 1}
                    </span>
                    <span className="truncate font-sarabun font-semibold" title={asset.fileName}>
                      {asset.fileName}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <div className="inline-flex items-center gap-1 bg-white border border-blue-200 rounded-lg px-1 py-0.5">
                      <button
                        type="button"
                        disabled={quantity <= 1}
                        onClick={() => setAssetQuantity(asset.id, quantity - 1)}
                        className="p-0.5 text-blue-700 hover:bg-blue-50 rounded disabled:opacity-30 cursor-pointer"
                        title="ลดจำนวน"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={quantity}
                        onChange={(e) => {
                          const parsed = parseInt(e.target.value, 10);
                          if (!Number.isNaN(parsed)) {
                            setAssetQuantity(asset.id, parsed);
                          }
                        }}
                        className="w-9 text-center text-[11px] font-mono font-bold text-slate-800 focus:outline-none"
                        aria-label={`จำนวนรูป ${asset.fileName}`}
                      />
                      <button
                        type="button"
                        disabled={quantity >= 99}
                        onClick={() => setAssetQuantity(asset.id, quantity + 1)}
                        className="p-0.5 text-blue-700 hover:bg-blue-50 rounded disabled:opacity-30 cursor-pointer"
                        title="เพิ่มจำนวน"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <span className="text-[10px] text-slate-500 pr-0.5 font-sarabun">รูป</span>
                    </div>

                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSelectedItem(idx, -1)}
                      className="p-1 text-slate-500 hover:text-blue-700 disabled:opacity-30 cursor-pointer"
                      title="เลื่อนขึ้น"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === selectedItems.length - 1}
                      onClick={() => moveSelectedItem(idx, 1)}
                      className="p-1 text-slate-500 hover:text-blue-700 disabled:opacity-30 cursor-pointer"
                      title="เลื่อนลง"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSelectAsset(asset.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                      title="เอาออก"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Row 3: Paired 2-Column Workspace (Photo Library + Live Print Preview side-by-side) */}
      <div className="no-print grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Photo Library, Selection & Safe Delete */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col">
          {/* Toolbar */}
          <div className="p-4 border-b border-slate-100 bg-slate-50/60 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setCategoryFilter('guardian_photo')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                    categoryFilter === 'guardian_photo'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  รูปผู้ปกครอง ({assets.filter((a) => a.category === 'guardian_photo').length})
                </button>
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                    categoryFilter === 'all'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  รูปทั้งหมดในระบบ ({assets.length})
                </button>
              </div>

              <div className="flex items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={handleSelectAllFiltered}
                  disabled={filteredAssets.length === 0}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <CheckSquare className="w-3.5 h-3.5 text-blue-600" />
                  <span>เลือกทั้งหมด</span>
                </button>
                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearSelection}
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-rose-50 text-rose-600 font-semibold cursor-pointer"
                  >
                    ล้างที่เลือก ({selectedIds.length})
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ค้นหาชื่อรูป หรือชื่อผู้ปกครอง/แม่แบบที่ผูกไว้..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 font-sarabun"
                />
              </div>

              <div className="flex items-center gap-1 text-[11px]">
                {(
                  [
                    { key: 'all', label: 'ทั้งหมด' },
                    { key: 'bound', label: 'ผูกข้อมูล' },
                    { key: 'unbound', label: 'ไม่ได้ผูก' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setBindingFilter(item.key)}
                    className={`px-2.5 py-1.5 rounded-xl font-semibold border transition-colors cursor-pointer ${
                      bindingFilter === item.key
                        ? 'bg-slate-800 text-white border-slate-800'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Photo Cards Grid */}
          <div className="p-4">
            {paginatedAssets.length === 0 ? (
              <div className="py-16 text-center space-y-2">
                <ImageIcon className="w-10 h-10 text-slate-300 mx-auto" />
                <div className="text-sm font-bold text-slate-600">
                  ไม่พบรูปภาพตามเงื่อนไขที่เลือก
                </div>
                <p className="text-xs text-slate-400 font-sarabun">
                  อัปโหลดรูปผู้ปกครองในหน้าทะเบียนบัตร หรือกดปุ่มอัปโหลดรูปด้านบนเพื่อเริ่มพิมพ์
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {paginatedAssets.map((asset) => {
                  const isSelected = selectedIds.includes(asset.id);
                  const selectionOrder = selectedIds.indexOf(asset.id) + 1;
                  const qty = getAssetQuantity(asset.id);
                  const refs = referencesByAssetId.get(asset.id) || [];
                  const isBound = refs.length > 0;
                  const imgSrc =
                    asset.dataUrl ||
                    asset.storageUrl ||
                    storageService.resolveImageSrc(`firestore-asset://${asset.id}`, asset.id);

                  return (
                    <div
                      key={asset.id}
                      className={`group rounded-2xl border transition-all overflow-hidden flex flex-col justify-between bg-white ${
                        isSelected
                          ? 'border-blue-600 ring-2 ring-blue-500/20 shadow-sm'
                          : 'border-slate-200 hover:border-slate-300 shadow-2xs'
                      }`}
                    >
                      {/* Thumbnail & Select Trigger */}
                      <div
                        onClick={() => toggleSelectAsset(asset.id)}
                        className="relative bg-slate-100 h-32 flex items-center justify-center overflow-hidden cursor-pointer p-2"
                      >
                        {imgSrc ? (
                          <img
                            src={imgSrc}
                            alt={asset.fileName}
                            className="max-w-full max-h-full object-contain rounded-lg"
                          />
                        ) : (
                          <ImageIcon className="w-8 h-8 text-slate-300" />
                        )}

                        {/* Selection Checkbox & Quantity Badge */}
                        <div className="absolute top-2 left-2 flex items-center gap-1">
                          {isSelected ? (
                            <>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-600 text-white text-[10px] font-bold shadow-xs">
                                <Check className="w-3 h-3" />
                                #{selectionOrder}
                              </span>
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-lg bg-emerald-600 text-white text-[10px] font-mono font-bold shadow-xs">
                                ×{qty}
                              </span>
                            </>
                          ) : (
                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-white/90 border border-slate-300 text-slate-400 group-hover:text-blue-600 shadow-2xs">
                              <Square className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>

                        {/* Binding Status Badge */}
                        <div className="absolute bottom-2 left-2 right-2 flex justify-start">
                          {isBound ? (
                            <span
                              className="px-1.5 py-0.5 rounded-md bg-amber-100/95 text-amber-900 border border-amber-300 text-[10px] font-semibold truncate max-w-full"
                              title={refs.map((r) => `${r.label} (${r.detail || ''})`).join('\n')}
                            >
                              ผูกข้อมูล ({refs.length})
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded-md bg-emerald-100/95 text-emerald-800 border border-emerald-300 text-[10px] font-semibold">
                              ไม่ได้ผูกข้อมูล
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Meta & Actions */}
                      <div className="p-2.5 space-y-2 text-xs border-t border-slate-100">
                        <div>
                          <div
                            className="font-bold text-slate-800 truncate text-[11px]"
                            title={asset.fileName}
                          >
                            {asset.fileName}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                            {asset.width}×{asset.height} • {formatFileSize(asset.compressedSize)}
                          </div>
                          {isBound && (
                            <div
                              className="text-[10px] text-slate-600 font-sarabun truncate mt-0.5"
                              title={refs.map((r) => r.label).join(', ')}
                            >
                              {refs[0].label}
                            </div>
                          )}
                        </div>

                        {isSelected ? (
                          <div className="space-y-1.5 pt-1 border-t border-slate-100">
                            <div className="flex items-center justify-between gap-1 bg-blue-50/70 border border-blue-200/80 rounded-lg px-1.5 py-1">
                              <span className="text-[10px] font-bold text-blue-900 font-sarabun">
                                จำนวน
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={qty <= 1}
                                  onClick={() => setAssetQuantity(asset.id, qty - 1)}
                                  className="w-5 h-5 rounded bg-white border border-blue-200 text-blue-700 hover:bg-blue-100 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                                  title="ลดจำนวน"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <input
                                  type="number"
                                  min={1}
                                  max={99}
                                  value={qty}
                                  onChange={(e) => {
                                    const parsed = parseInt(e.target.value, 10);
                                    if (!Number.isNaN(parsed)) {
                                      setAssetQuantity(asset.id, parsed);
                                    }
                                  }}
                                  className="w-9 text-center py-0.5 text-[11px] font-mono font-bold bg-white border border-blue-200 rounded text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                />
                                <button
                                  type="button"
                                  disabled={qty >= 99}
                                  onClick={() => setAssetQuantity(asset.id, qty + 1)}
                                  className="w-5 h-5 rounded bg-white border border-blue-200 text-blue-700 hover:bg-blue-100 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                                  title="เพิ่มจำนวน"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-1.5">
                              <button
                                type="button"
                                onClick={() => toggleSelectAsset(asset.id)}
                                className="flex-1 py-1 px-2 rounded-lg text-[11px] font-bold bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer"
                              >
                                ยกเลิกเลือก
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRequestDeleteAsset(asset)}
                                className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                  isBound
                                    ? 'text-amber-600 border-amber-200 bg-amber-50/70 hover:bg-amber-100'
                                    : 'text-rose-600 border-rose-200 bg-rose-50/70 hover:bg-rose-100'
                                }`}
                                title={
                                  isBound
                                    ? 'รูปนี้ถูกผูกข้อมูลอยู่ (คลิกเพื่อดูรายละเอียด)'
                                    : 'ลบรูปภาพนี้ออกจากระบบ'
                                }
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => toggleSelectAsset(asset.id)}
                              className="flex-1 py-1 px-2 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                            >
                              เลือกพิมพ์
                            </button>

                            <button
                              type="button"
                              onClick={() => handleRequestDeleteAsset(asset)}
                              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                isBound
                                  ? 'text-amber-600 border-amber-200 bg-amber-50/70 hover:bg-amber-100'
                                  : 'text-rose-600 border-rose-200 bg-rose-50/70 hover:bg-rose-100'
                              }`}
                              title={
                                isBound
                                  ? 'รูปนี้ถูกผูกข้อมูลอยู่ (คลิกเพื่อดูรายละเอียด)'
                                  : 'ลบรูปภาพนี้ออกจากระบบ'
                              }
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Numbered Pagination */}
          {filteredAssets.length > ITEMS_PER_PAGE && (
            <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between gap-2 flex-wrap text-xs">
              <span className="text-[11px] text-slate-500 font-sarabun">
                หน้า <strong className="font-mono text-slate-700">{safePage}</strong> /{' '}
                <strong className="font-mono text-slate-700">{totalPages}</strong> (ทั้งหมด{' '}
                {filteredAssets.length} รูป)
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                {pageNumbers.map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setCurrentPage(num)}
                    className={`min-w-[28px] h-7 px-2 rounded-lg text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                      num === safePage
                        ? 'bg-blue-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {num}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Embedded Live Print Preview (paired side-by-side with Photo Library) */}
        <div className="lg:col-span-6 lg:sticky lg:top-4 bg-slate-100 rounded-2xl border border-slate-200 overflow-hidden flex flex-col">
          <div className="px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap">
            <div className="text-xs font-bold text-slate-800 flex items-center gap-2 flex-wrap">
              <span>หน้าตัวอย่างการพิมพ์ (Print Preview)</span>
              <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-mono">
                จุได้ {sheetMetrics.colsPerPage}×{sheetMetrics.rowsPerPage} = {sheetMetrics.perPage} รูป/แผ่น
              </span>
              {previewPages.length > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-mono">
                  {previewPages.length} แผ่น{' '}
                  {paperSizePreset === 'a4'
                    ? 'A4'
                    : `(${effectivePaperWidthCm}×${effectivePaperHeightCm} ซม.)`}
                </span>
              )}
            </div>

            <div className="inline-flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
              <button
                type="button"
                onClick={() =>
                  setPreviewZoom((z) => Math.max(0.3, Number((z - 0.1).toFixed(2))))
                }
                className="p-1 text-slate-600 hover:text-slate-900 hover:bg-white rounded cursor-pointer"
                title="ย่อตัวอย่าง"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-1.5 font-mono text-[11px] font-bold text-slate-700">
                {Math.round(previewZoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() =>
                  setPreviewZoom((z) => Math.min(1.0, Number((z + 0.1).toFixed(2))))
                }
                className="p-1 text-slate-600 hover:text-slate-900 hover:bg-white rounded cursor-pointer"
                title="ขยายตัวอย่าง"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="p-4 overflow-auto max-h-[680px] flex justify-center">
            {expandedSelectedAssets.length === 0 ? (
              <div className="py-16 text-center space-y-2 max-w-xs">
                <Printer className="w-10 h-10 text-slate-300 mx-auto" />
                <div className="text-xs font-bold text-slate-600">
                  ยังไม่ได้เลือกรูปสำหรับแสดงตัวอย่างการพิมพ์
                </div>
                <p className="text-[11px] text-slate-400 font-sarabun">
                  คลิกเลือกรูปผู้ปกครองจากรายการด้านซ้าย ระบุจำนวนรูปที่ต้องการเพื่อดูตัวอย่างขนาด{' '}
                  {effectivePhotoWidthCm} × {effectivePhotoHeightCm} ซม. แบบ{' '}
                  {layout === 'vertical' ? 'เรียงแนวตั้ง' : 'เรียงแนวนอน'}
                </p>
              </div>
            ) : (
              <PhotoPrintSheet
                assets={expandedSelectedAssets}
                layout={layout}
                paperOrientation={effectivePaperOrientation}
                paperWidthMm={effectivePaperWidthMm}
                paperHeightMm={effectivePaperHeightMm}
                photoWidthMm={effectivePhotoWidthMm}
                photoHeightMm={effectivePhotoHeightMm}
                gapMm={effectiveGapMm}
                horizontalAlign={horizontalAlign}
                verticalAlign={verticalAlign}
                marginsMm={marginsMm}
                showCutLines={showCutLines}
                stripExtension={stripExtension}
                showGuardianName={showGuardianName}
                fitMode={fitMode}
                guardians={guardians}
                zoom={previewZoom}
                isPrintMode={false}
              />
            )}
          </div>
        </div>
      </div>

      {/* Fullscreen Print Preview Modal */}
      {isFullscreenPreviewOpen && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex flex-col">
          <div className="bg-white border-b border-slate-200 px-5 py-3 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                หน้าตัวอย่างการพิมพ์รูปผู้ปกครอง — ขนาด {effectivePhotoWidthCm} × {effectivePhotoHeightCm} ซม. ({layout === 'vertical' ? 'เรียงแนวตั้ง' : 'เรียงแนวนอน'})
              </h3>
              <p className="text-[11px] text-slate-500 font-sarabun">
                จำนวน {expandedSelectedAssets.length} รูป ({selectedItems.length} รายการ) • จุสูงสุด{' '}
                {sheetMetrics.perPage} รูป/แผ่น • {previewPages.length} แผ่น{' '}
                {paperSizePreset === 'a4'
                  ? `A4 ${paperOrientation === 'portrait' ? 'แนวตั้ง' : 'แนวนอน'}`
                  : `กระดาษ ${effectivePaperWidthCm} × ${effectivePaperHeightCm} ซม.`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleOpenPrintPreviewTab}
                className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>เปิดแท็บสั่งพิมพ์จริง (Print)</span>
              </button>
              <button
                type="button"
                onClick={() => setIsFullscreenPreviewOpen(false)}
                className="p-2 text-slate-500 hover:text-slate-800 bg-slate-100 rounded-xl cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto p-6 flex justify-center">
            <PhotoPrintSheet
              assets={expandedSelectedAssets}
              layout={layout}
              paperOrientation={effectivePaperOrientation}
              paperWidthMm={effectivePaperWidthMm}
              paperHeightMm={effectivePaperHeightMm}
              photoWidthMm={effectivePhotoWidthMm}
              photoHeightMm={effectivePhotoHeightMm}
              gapMm={effectiveGapMm}
              horizontalAlign={horizontalAlign}
              verticalAlign={verticalAlign}
              marginsMm={marginsMm}
              showCutLines={showCutLines}
              stripExtension={stripExtension}
              showGuardianName={showGuardianName}
              fitMode={fitMode}
              guardians={guardians}
              zoom={0.85}
              isPrintMode={false}
            />
          </div>
        </div>
      )}

      {/* Blocked Delete Warning Modal (Image is bound to existing records) */}
      {blockedDeleteTarget && (
        <div className="no-print fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 bg-amber-50 border-b border-amber-200 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-bold text-amber-950">
                  ไม่สามารถลบรูปภาพออกจากระบบได้
                </h3>
                <p className="text-xs text-amber-800 font-sarabun mt-0.5">
                  รูปภาพ <strong className="font-mono break-all">{blockedDeleteTarget.asset.fileName}</strong>{' '}
                  ยังถูกผูกกับข้อมูลในระบบอยู่
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBlockedDeleteTarget(null)}
                className="text-amber-700 hover:text-amber-900 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="font-bold text-slate-700">
                รายการที่กำลังใช้งานรูปนี้อยู่ ({blockedDeleteTarget.refs.length} รายการ):
              </div>
              <div className="max-h-52 overflow-y-auto space-y-2">
                {blockedDeleteTarget.refs.map((ref, idx) => (
                  <div
                    key={`${ref.type}_${ref.id}_${idx}`}
                    className="p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    <div className="font-bold text-slate-800">{ref.label}</div>
                    {ref.detail && (
                      <div className="text-[11px] text-slate-500 font-sarabun mt-0.5">
                        {ref.detail}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 font-sarabun leading-relaxed bg-blue-50/70 border border-blue-100 p-2.5 rounded-xl">
                หากต้องการลบรูปภาพนี้ กรุณาไปเปลี่ยนรูปหรือลบข้อมูลผู้ปกครอง/แม่แบบที่ผูกอยู่ออกก่อน เพื่อป้องกันบัตรรับส่งแสดงผลภาพหาย
              </p>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setBlockedDeleteTarget(null)}
                className="px-4 py-2 text-xs font-bold text-white bg-slate-800 hover:bg-slate-900 rounded-xl cursor-pointer"
              >
                รับทราบ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Safe Delete Confirmation Modal (Only shown when asset has ZERO references) */}
      {confirmDeleteTarget && (
        <div className="no-print fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-sm w-full overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-100 flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-bold text-slate-900">
                  ยืนยันการลบรูปภาพถาวร
                </h3>
                <p className="text-xs text-emerald-700 font-sarabun mt-0.5 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>ตรวจสอบแล้ว: ไม่ได้ผูกกับข้อมูลใดๆ</span>
                </p>
              </div>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-200">
                <img
                  src={
                    confirmDeleteTarget.dataUrl ||
                    confirmDeleteTarget.storageUrl ||
                    ''
                  }
                  alt={confirmDeleteTarget.fileName}
                  className="w-12 h-16 object-cover rounded-lg border border-slate-200 bg-white shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-bold text-slate-800 truncate">
                    {confirmDeleteTarget.fileName}
                  </div>
                  <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                    {confirmDeleteTarget.width}×{confirmDeleteTarget.height} px •{' '}
                    {formatFileSize(confirmDeleteTarget.compressedSize)}
                  </div>
                  <div className="text-[10px] text-emerald-700 font-sarabun mt-0.5">
                    คืนพื้นที่ Firestore ประมาณ{' '}
                    {formatBytesDetailed(
                      confirmDeleteTarget.dataUrl
                        ? confirmDeleteTarget.dataUrl.length
                        : confirmDeleteTarget.compressedSize
                    )}
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 font-sarabun">
                รูปภาพจะถูกลบออกจากฐานข้อมูล Firebase Firestore และ Storage ทันที ไม่สามารถกู้คืนได้
              </p>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirmDeleteTarget(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl cursor-pointer disabled:opacity-50"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDeleteAsset}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>{isDeleting ? 'กำลังลบ...' : 'ยืนยันลบรูปภาพ'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
