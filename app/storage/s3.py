
import os
import uuid
from typing import BinaryIO

import boto3
from botocore.exceptions import ClientError


class S3DocumentStorage:
    """Private S3 storage for synthetic legal document uploads."""

    def __init__(self) -> None:
        self.bucket = os.environ["AWS_S3_DOCUMENTS_BUCKET"]
        self.region = os.getenv("AWS_REGION", "eu-west-2")

        # Uses the AWS SDK credential chain.
        # Do not hardcode AWS access keys here.
        self.client = boto3.client("s3", region_name=self.region)

    def upload(
        self,
        file: BinaryIO,
        matter_id: str,
        document_id: str,
        content_type: str = "application/pdf",
    ) -> str:
        """Upload a document under its matter-specific object prefix."""

        matter_uuid = uuid.UUID(matter_id)
        document_uuid = uuid.UUID(document_id)

        key = f"matters/{matter_uuid}/documents/{document_uuid}"

        self.client.upload_fileobj(
            file,
            self.bucket,
            key,
            ExtraArgs={
                "ContentType": content_type,
                "ServerSideEncryption": "AES256",
                "Metadata": {
                    "matter-id": str(matter_uuid),
                    "document-id": str(document_uuid),
                },
            },
        )

        return key

    def download(self, key: str) -> bytes:
        """Download an object after the application has authorised access."""

        try:
            response = self.client.get_object(
                Bucket=self.bucket,
                Key=key,
            )
            return response["Body"].read()
        except ClientError:
            raise

    def delete(self, key: str) -> None:
        """Delete an object after the application has authorised the operation."""

        self.client.delete_object(
            Bucket=self.bucket,
            Key=key,
        )
