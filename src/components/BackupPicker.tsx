interface Props {
  inputRef: React.Ref<HTMLInputElement>;
  onPick: (file: File) => void;
}

/** The hidden file box behind the restore buttons. */
export function BackupPicker({ inputRef, onPick }: Props) {
  return (
    <input
      ref={inputRef}
      type="file"
      accept=".json,application/json"
      aria-label="Backup file"
      hidden
      onChange={(e) => {
        const file = e.target.files?.[0];
        // Cleared, so that picking the same file again is noticed.
        e.target.value = '';
        if (file) onPick(file);
      }}
    />
  );
}
