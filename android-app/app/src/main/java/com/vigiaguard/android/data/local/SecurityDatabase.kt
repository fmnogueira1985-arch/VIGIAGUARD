package com.vigiaguard.android.data.local

import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.RoomDatabase
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "scanned_apps")
data class ScannedAppEntity(
    @PrimaryKey val packageName: String,
    val appName: String,
    val installerPackage: String?,
    val signingCertSha256: String,
    val riskScore: Int,
    val riskLevel: String,
    val hasLauncherIcon: Boolean,
    val isDeviceAdminActive: Boolean,
    val isAccessibilityEnabled: Boolean,
    val indicatorsJson: String,
    val permissionsJson: String,
    val lastScannedAtMs: Long,
    val userTrusted: Boolean = false
)

@Entity(tableName = "security_alerts")
data class SecurityAlertEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val timestampMs: Long,
    val packageName: String,
    val appName: String,
    val category: String,
    val severity: String,
    val title: String,
    val evidence: String,
    val acknowledged: Boolean = false
)

@Entity(tableName = "permission_audit_log")
data class PermissionAuditEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val observedAtMs: Long,
    val packageName: String,
    val permissionName: String,
    val eventType: String // GRANTED | REVOKED | NEW_INSTALL
)

@Entity(tableName = "remote_command_log")
data class RemoteCommandEntity(
    @PrimaryKey val commandId: String,
    val receivedAtMs: Long,
    val commandType: String,
    val hmacSignature: String,
    val previousHash: String,
    val entryHash: String,
    val executionStatus: String
)

@Dao
interface SecurityDao {
    @Query("SELECT * FROM scanned_apps ORDER BY riskScore DESC")
    fun observeAppsByRisk(): Flow<List<ScannedAppEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertApps(apps: List<ScannedAppEntity>)

    @Query("SELECT * FROM security_alerts ORDER BY timestampMs DESC LIMIT 200")
    fun observeAlerts(): Flow<List<SecurityAlertEntity>>

    @Insert
    suspend fun insertAlert(alert: SecurityAlertEntity)

    @Query("UPDATE security_alerts SET acknowledged = 1 WHERE id = :alertId")
    suspend fun acknowledgeAlert(alertId: Long)

    @Insert
    suspend fun insertPermissionEvent(event: PermissionAuditEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertRemoteCommand(command: RemoteCommandEntity)

    @Query("SELECT * FROM remote_command_log ORDER BY receivedAtMs DESC LIMIT 100")
    fun observeRemoteCommands(): Flow<List<RemoteCommandEntity>>
}

@Database(
    entities = [
        ScannedAppEntity::class,
        SecurityAlertEntity::class,
        PermissionAuditEntity::class,
        RemoteCommandEntity::class
    ],
    version = 1,
    exportSchema = false
)
abstract class SecurityDatabase : RoomDatabase() {
    abstract fun securityDao(): SecurityDao
}
