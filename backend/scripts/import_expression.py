"""
Import the private tissue expression table (CSV or Excel) into expression.db.

    python scripts/import_expression.py "D:/private/expression.xlsx" --unit TPM

Each run replaces the previous dataset. Only counts and row numbers are printed,
never gene IDs or values, so the output is safe to share.
"""

import argparse
import os
import sys

import pandas as pd

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from core.security import load_env_files
from services import expression_store


def _row_numbers(mask) -> str:
    """Spreadsheet row numbers (header is row 1) for the first few flagged rows."""
    rows = [index + 2 for index, flagged in enumerate(mask) if flagged]
    return ", ".join(map(str, rows[:10])) + (" ..." if len(rows) > 10 else "")


def load_rows(path: str, sheet=0) -> list:
    if path.lower().endswith((".xlsx", ".xlsm")):
        frame = pd.read_excel(path, sheet_name=sheet, dtype=object)
    else:
        frame = pd.read_csv(path, sep=None, engine="python", dtype=object, encoding="utf-8-sig", skip_blank_lines=False)

    frame.columns = [" ".join(str(column).split()).lower() for column in frame.columns]
    expected = ["gene", *(tissue.lower() for tissue in expression_store.TISSUES)]
    missing = [column for column in expected if column not in frame.columns]
    if missing:
        raise ValueError(f"Thiếu cột: {', '.join(missing)}")
    if frame.columns.duplicated().any():
        raise ValueError("Có cột bị trùng tên.")
    frame = frame[expected]

    blank = frame.isna().all(axis=1)
    no_gene = (frame["gene"].isna() | (frame["gene"].astype(str).str.strip() == "")) & ~blank
    if no_gene.any():
        raise ValueError(f"Thiếu mã gen ở dòng: {_row_numbers(no_gene)}")

    keys = frame["gene"].map(lambda gene: None if pd.isna(gene) else expression_store.normalize_gene_id(gene))
    duplicated = keys.duplicated(keep=False) & ~blank
    if duplicated.any():
        raise ValueError(f"{int(duplicated.sum())} dòng bị trùng mã gen, gồm dòng: {_row_numbers(duplicated)}")

    tissues = frame[expected[1:]]
    numbers = tissues.apply(pd.to_numeric, errors="coerce")
    invalid = ((numbers.isna() & tissues.notna()) | numbers.isin([float("inf"), float("-inf")])).any(axis=1)
    if invalid.any():
        raise ValueError(f"Có giá trị không phải số ở dòng: {_row_numbers(invalid)}")

    rows = [
        (str(gene).strip(), [None if pd.isna(value) else float(value) for value in values])
        for gene, values, is_blank in zip(frame["gene"], numbers.to_numpy(), blank, strict=True)
        if not is_blank
    ]
    if not rows:
        raise ValueError("File không có dòng dữ liệu nào.")
    return rows


def main() -> int:
    parser = argparse.ArgumentParser(description="Nạp dữ liệu biểu hiện gen theo mô.")
    parser.add_argument("path", help="Đường dẫn file .csv hoặc .xlsx")
    parser.add_argument("--sheet", default=0, help="Tên sheet Excel (mặc định: sheet đầu tiên)")
    parser.add_argument("--unit", default="", help="Đơn vị hiển thị, ví dụ TPM hoặc FPKM")
    parser.add_argument("--source", default="", help="Nguồn dữ liệu hiển thị dưới biểu đồ")
    args = parser.parse_args()

    load_env_files()
    try:
        rows = load_rows(args.path, args.sheet)
    except FileNotFoundError:
        print("Lỗi: không tìm thấy file.")
        return 1
    except ValueError as error:
        print(f"Lỗi: {error}")
        return 1
    expression_store.replace_all(rows, args.unit, args.source)
    empty = sum(value is None for _, values in rows for value in values)
    print(f"Đã nạp {len(rows)} gen, {len(expression_store.TISSUES)} mô, {empty} ô trống.")
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
