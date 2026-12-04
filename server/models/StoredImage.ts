import { Column, DataType, Model, PrimaryKey, Table } from 'sequelize-typescript';

/**
 * Uploaded images kept in the database (UPLOADS_STORAGE=database), for hosts whose disk is wiped on
 * every deploy or restart, like Render's free plan. Served on /data/uploads/:name like files on disk.
 */
@Table({ tableName: 'stored_images', updatedAt: false })
export class StoredImage extends Model {
  @PrimaryKey @Column(DataType.STRING) name!: string;
  @Column({ type: DataType.STRING, allowNull: false }) contentType!: string;
  @Column({ type: DataType.INTEGER, allowNull: false }) size!: number;
  @Column({ type: DataType.BLOB, allowNull: false }) data!: Buffer;
}
