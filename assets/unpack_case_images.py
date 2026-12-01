"""Verify and unpack the 178 case-reference images into the repository root."""

from hashlib import sha256
from io import BytesIO
from pathlib import Path
import re
from zipfile import ZipFile

ASSETS = Path(__file__).resolve().parent
REPOSITORY = ASSETS.parent
PART_NAMES = tuple(f"case-images.zip.part-{number:02d}" for number in range(1, 9))
ARCHIVE_SHA256 = "e964b79c479f34db2860706e0762a032b62b697950ab6f4ed5b3a40629b11fd7"
IMAGE_PATH = re.compile(r"images/[A-Z]+-\d+\.jpg")


def main():
    data = b"".join((ASSETS / name).read_bytes() for name in PART_NAMES)
    if sha256(data).hexdigest() != ARCHIVE_SHA256:
        raise SystemExit("The case-image archive did not match its checksum.")

    with ZipFile(BytesIO(data)) as archive:
        names = archive.namelist()
        if len(set(names)) != 178 or len(names) != 178:
            raise SystemExit("The case-image archive must contain 178 distinct entries.")
        if not all(IMAGE_PATH.fullmatch(name) for name in names):
            raise SystemExit("The case-image archive contains an unexpected path.")
        if archive.testzip() is not None:
            raise SystemExit("An image in the case-image archive failed its integrity check.")
        archive.extractall(REPOSITORY)

    print("Unpacked 178 case images.")


if __name__ == "__main__":
    main()
